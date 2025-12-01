const fs = require("fs");
const path = require("path");

// Tentukan lokasi folder 'data'
const DATA_DIR = path.join(__dirname, "../data");

// Pastikan folder 'data' ada
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

// Fungsi Generik Membaca Data
function read(filename, defaultData = []) {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultData, null, 2));
    return defaultData;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    return defaultData;
  }
}

// Fungsi Generik Menyimpan Data
function write(filename, data) {
  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

module.exports = { read, write };
