# IoT MQTT Backend - ESP32 Sensor Monitoring

Backend sistem monitoring sensor IoT menggunakan ESP32, MQTT, Node.js, Express, dan MySQL.

## 📋 Fitur

- ✅ Subscribe data sensor dari MQTT (suhu, kelembaban, lux)
- ✅ Simpan data ke database MySQL
- ✅ REST API untuk akses data sensor
- ✅ Dashboard web realtime
- ✅ Kontrol relay via MQTT
- ✅ Statistik agregasi data

## 🛠️ Teknologi

- **Backend**: Node.js + Express.js
- **Database**: MySQL
- **MQTT Broker**: HiveMQ (broker.hivemq.com)
- **Frontend**: HTML/CSS/JavaScript

## 📦 Instalasi

1. Clone repository:
```bash
git clone <repository-url>
cd tugasuasiot
```

2. Install dependencies:
```bash
npm install
```

3. Setup database MySQL:
- Buat database `utsiot`
- Import struktur tabel dari `database.sql` (jika ada)
- Atau buat tabel manual:
```sql
CREATE TABLE data_sensor (
  id INT PRIMARY KEY AUTO_INCREMENT,
  suhu DECIMAL(20,6),
  humidity DECIMAL(20,6),
  lux INT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  relay VARCHAR(50),
  month TIMESTAMP NULL,
  year TIMESTAMP NULL
);
```

4. Konfigurasi environment:
- Copy `.env.example` ke `.env` atau edit `.env` langsung
- Sesuaikan konfigurasi database dan MQTT

5. Jalankan server:
```bash
npm start
```

Server akan berjalan di `http://localhost:3000`

## 🌐 API Endpoints

### Data Sensor
- `GET /api/sensor/latest` - Data sensor terbaru (dari database)
- `GET /api/sensor/latest-realtime` - Data sensor realtime (dari memory)
- `GET /api/sensor/history?limit=20` - Riwayat data sensor
- `GET /api/sensor/history-realtime?limit=20` - Riwayat realtime
- `GET /api/sensor/date?start=...&end=...` - Data berdasarkan tanggal
- `GET /api/sensor/total` - Total data di database
- `GET /api/sensor/stats` - Statistik agregasi

### Kontrol Relay
- `POST /api/relay/command` - Kirim perintah relay (on/off/auto)

### Status
- `GET /api/status` - Status koneksi MQTT dan database

## 📡 MQTT Topics

- **Subscribe (Data dari ESP32)**: `rafi/data`
- **Publish (Perintah ke Relay)**: `rafi/cmd`

### Format JSON dari ESP32:
```json
{
  "suhu": 25.5,
  "kelembaban": 60.2,
  "lux": 850,
  "relay": "ON"
}
```

## 🎮 Cara Pakai

1. Jalankan simulasi ESP32 di Wokwi dengan kode yang sesuai
2. Pastikan ESP32 terhubung ke broker MQTT yang sama
3. Akses dashboard: `http://localhost:3000`
4. Gunakan tombol di dashboard untuk kontrol relay

## 📁 Struktur Project

```
tugasuasiot/
├── server.js          # Main server & API endpoints
├── db.js              # Database connection & queries
├── .env               # Environment configuration
├── package.json       # Dependencies
├── public/
│   └── index.html     # Dashboard web
└── README.md          # Dokumentasi
```

## 👨‍💻 Author

Rafi - UAS IoT Project

## 📝 License

ISC
