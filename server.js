const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const bodyParser = require('body-parser');
const db = require('./utils/db');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static('public'));
app.use(bodyParser.json());
app.use(session({
    secret: 'kunci_rahasia_final_project',
    resave: false,
    saveUninitialized: true
}));

// --- LOAD DATA ---
let users = db.read('users.json', []);
let candidates = db.read('candidates.json', []);
let settings = db.read('settings.json', { isOpen: true }); // Default: Buka
let logs = [];

// Admin Default
if (!users.find(u => u.username === 'admin')) {
    users.push({ username: 'admin', password: bcrypt.hashSync('admin123', 10), role: 'admin', hasVoted: false });
    db.write('users.json', users);
}

function addLog(msg) {
    logs.unshift({ time: new Date().toLocaleTimeString(), message: msg });
    if (logs.length > 50) logs.pop();
    io.emit('updateLogs', logs);
}

// --- API ---
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    if (users.find(u => u.username === username)) return res.json({ ok: false, msg: 'Username terpakai' });
    users.push({ username, password: bcrypt.hashSync(password, 10), role: 'user', hasVoted: false });
    db.write('users.json', users);
    addLog(`Register: ${username}`);
    res.json({ ok: true });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username);
    if (user && bcrypt.compareSync(password, user.password)) {
        req.session.user = { username: user.username, role: user.role, hasVoted: user.hasVoted };
        addLog(`Login: ${username}`);
        res.json({ ok: true, user: req.session.user });
    } else {
        res.json({ ok: false, msg: 'Gagal Login' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ ok: true });
});

// KODE BARU (Solusi)
app.get('/api/session', (req, res) => {
    if (req.session.user) {
        // Ambil data terbaru langsung dari database memori (users array)
        // Jangan ambil dari req.session.user karena itu data lama (cache)
        const freshUser = users.find(u => u.username === req.session.user.username);
        
        if (freshUser) {
            // Update sesi dengan data terbaru
            req.session.user = { 
                username: freshUser.username, 
                role: freshUser.role, 
                hasVoted: freshUser.hasVoted 
            };
            return res.json(req.session.user);
        }
    }
    res.json(null);
});

// --- SOCKET ---
io.on('connection', (socket) => {
    // Kirim data lengkap termasuk status settings
    socket.emit('initData', { candidates, logs, isOpen: settings.isOpen });

    socket.on('vote', ({ id, username }) => {
        // Cek apakah voting sedang DITUTUP
        settings = db.read('settings.json');
        if (!settings.isOpen) {
            return socket.emit('errorMsg', 'Maaf, sesi voting sedang ditutup oleh Admin.');
        }

        users = db.read('users.json');
        const uIdx = users.findIndex(u => u.username === username);
        if (uIdx !== -1 && !users[uIdx].hasVoted) {
            const cand = candidates.find(c => c.id === id);
            if (cand) {
                cand.votes++;
                users[uIdx].hasVoted = true;
                db.write('candidates.json', candidates);
                db.write('users.json', users);
                addLog(`${username} memilih ${cand.name}`);
                io.emit('updateData', candidates);
                socket.emit('voteSuccess');
            }
        }
    });

    // ADMIN: Toggle Status (Buka/Tutup)
    socket.on('adminToggleStatus', () => {
        settings.isOpen = !settings.isOpen;
        db.write('settings.json', settings);
        addLog(`ADMIN: Mengubah status voting menjadi ${settings.isOpen ? 'BUKA' : 'TUTUP'}`);
        io.emit('statusChanged', settings.isOpen);
    });

    // ADMIN: Rayakan Pemenang
    socket.on('adminCelebrate', () => {
        addLog('ADMIN: Mengumumkan hasil akhir!');
        io.emit('triggerConfetti'); // Perintah meledakkan confetti ke semua klien
    });

    socket.on('adminAdd', (name) => {
        candidates.push({ id: Date.now(), name, votes: 0 });
        db.write('candidates.json', candidates);
        io.emit('updateData', candidates);
    });

    socket.on('adminDelete', (id) => {
        candidates = candidates.filter(c => c.id !== id);
        db.write('candidates.json', candidates);
        io.emit('updateData', candidates);
    });

    socket.on('adminReset', () => {
        candidates.forEach(c => c.votes = 0);
        users.forEach(u => { if(u.role !== 'admin') u.hasVoted = false; });
        db.write('candidates.json', candidates);
        db.write('users.json', users);
        settings.isOpen = true; // Reset status jadi buka
        db.write('settings.json', settings);
        addLog('ADMIN: Reset Sistem');
        io.emit('updateData', candidates);
        io.emit('globalReset');
    });
});

server.listen(3000, () => console.log('Server MAXIMAL jalan di http://localhost:3000'));