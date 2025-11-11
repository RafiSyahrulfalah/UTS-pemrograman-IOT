const express = require('express');
const mqtt = require('mqtt');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Import database module
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Untuk serve file HTML/CSS/JS

// ===== STORAGE DATA =====
// Menyimpan data sensor terbaru
let latestSensorData = {
  suhu: null,
  humidity: null,
  lux: null,
  relay_state: null,
  device_id: null,
  timestamp: null
};

// Menyimpan riwayat data (max 100 data terakhir)
let sensorHistory = [];
const MAX_HISTORY = 100;

// ===== MQTT CLIENT SETUP =====
const mqttBroker = process.env.MQTT_BROKER || 'mqtt://broker.hivemq.com';
const mqttClient = mqtt.connect(mqttBroker, {
  port: parseInt(process.env.MQTT_PORT) || 1883,
  clientId: `backend_server_${Math.random().toString(16).substring(2, 8)}`
});

// Event: Koneksi MQTT berhasil
mqttClient.on('connect', () => {
  console.log('✅ Terhubung ke MQTT Broker:', mqttBroker);
  
  // Subscribe ke topik data sensor
  const topicData = process.env.MQTT_TOPIC_DATA || 'proyek/iot/data';
  mqttClient.subscribe(topicData, (err) => {
    if (!err) {
      console.log(`📡 Subscribe ke topik: ${topicData}`);
    } else {
      console.error('❌ Gagal subscribe:', err);
    }
  });
});

// Event: Menerima pesan MQTT
mqttClient.on('message', async (topic, message) => {
  try {
    // Parse JSON dari ESP32
    const data = JSON.parse(message.toString());
    
    console.log('\n📩 Data diterima dari MQTT:');
    console.log(JSON.stringify(data, null, 2));
    
    // Mapping field dari Wokwi ke format database
    // Wokwi: {suhu, kelembaban, lux, relay}
    // Database: {suhu, humidity, lux, relay}
    const mappedData = {
      suhu: data.suhu,
      humidity: data.kelembaban || data.humidity, // Support both field names
      lux: data.lux,
      relay_state: data.relay === 'ON' || data.relay === true, // Convert to boolean
      device_id: data.device_id || 'Rafi-ESP32',
      timestamp: new Date().toISOString()
    };
    
    // Update data terbaru dengan timestamp
    latestSensorData = mappedData;
    
    // Tambahkan ke history
    sensorHistory.unshift(latestSensorData); // Tambah di awal array
    
    // Batasi history max 100 data
    if (sensorHistory.length > MAX_HISTORY) {
      sensorHistory = sensorHistory.slice(0, MAX_HISTORY);
    }
    
    // ===== SIMPAN KE DATABASE =====
    try {
      // Konversi relay_state (true/false atau 'ON'/'OFF') ke string ('true'/'false')
      const relayStatus = (data.relay === 'ON' || data.relay === true) ? 'true' : 'false';
      
      await db.insertSensorData(mappedData.suhu, mappedData.humidity, mappedData.lux, relayStatus);
      console.log('✅ Data berhasil disimpan ke database MySQL');
    } catch (dbError) {
      console.error('⚠️ Gagal simpan ke database:', dbError.message);
      // Tetap lanjutkan walaupun gagal simpan ke DB
    }
    
  } catch (error) {
    console.error('❌ Error parsing JSON:', error.message);
    console.error('Raw message:', message.toString());
  }
});

// Event: Error MQTT
mqttClient.on('error', (error) => {
  console.error('❌ MQTT Error:', error);
});

// ===== REST API ENDPOINTS =====

// GET: Data sensor terbaru dari DATABASE
app.get('/api/sensor/latest', async (req, res) => {
  try {
    const data = await db.getLatestSensorData(1);
    
    if (data.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Belum ada data di database'
      });
    }
    
    res.json({
      success: true,
      data: data[0],
      source: 'database'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error mengambil data dari database',
      error: error.message
    });
  }
});

// GET: Data sensor terbaru dari MEMORI (realtime)
app.get('/api/sensor/latest-realtime', (req, res) => {
  if (!latestSensorData.timestamp) {
    return res.status(404).json({
      success: false,
      message: 'Belum ada data dari sensor'
    });
  }
  
  res.json({
    success: true,
    data: latestSensorData
  });
});

// GET: Riwayat data sensor dari DATABASE
app.get('/api/sensor/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const data = await db.getLatestSensorData(limit);
    
    res.json({
      success: true,
      count: data.length,
      data: data,
      source: 'database'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error mengambil history dari database',
      error: error.message
    });
  }
});

// GET: Riwayat data sensor dari MEMORI
app.get('/api/sensor/history-realtime', (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  
  res.json({
    success: true,
    count: sensorHistory.length,
    data: sensorHistory.slice(0, limit),
    source: 'memory'
  });
});

// POST: Kirim perintah ke relay (ON/OFF/AUTO)
app.post('/api/relay/command', (req, res) => {
  const { command } = req.body;
  
  if (!command) {
    return res.status(400).json({
      success: false,
      message: 'Command tidak boleh kosong (gunakan: on, off, atau auto)'
    });
  }
  
  const validCommands = ['on', 'off', 'auto'];
  const cmd = command.toLowerCase();
  
  if (!validCommands.includes(cmd)) {
    return res.status(400).json({
      success: false,
      message: 'Command tidak valid. Gunakan: on, off, atau auto'
    });
  }
  
  // Publish perintah ke MQTT
  const topicCmd = process.env.MQTT_TOPIC_RELAY_CMD || 'proyek/iot/relay/perintah';
  
  console.log(`\n📤 Mengirim perintah "${cmd}" ke topik: ${topicCmd}`);
  
  mqttClient.publish(topicCmd, cmd, (err) => {
    if (err) {
      console.error('❌ Gagal publish MQTT:', err);
      return res.status(500).json({
        success: false,
        message: 'Gagal mengirim perintah ke MQTT',
        error: err.message
      });
    }
    
    console.log(`✅ Perintah "${cmd}" berhasil dipublish ke ${topicCmd}`);
    
    res.json({
      success: true,
      message: `Perintah "${cmd}" berhasil dikirim ke relay`,
      command: cmd,
      topic: topicCmd
    });
  });
});

// GET: Data sensor berdasarkan tanggal
app.get('/api/sensor/date', async (req, res) => {
  try {
    const { start, end, limit } = req.query;
    
    if (!start || !end) {
      return res.status(400).json({
        success: false,
        message: 'Parameter start dan end harus diisi (format: YYYY-MM-DD HH:mm:ss)'
      });
    }
    
    const data = await db.getSensorDataByDate(start, end, parseInt(limit) || 100);
    
    res.json({
      success: true,
      count: data.length,
      data: data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error mengambil data',
      error: error.message
    });
  }
});

// GET: Total data di database
app.get('/api/sensor/total', async (req, res) => {
  try {
    const total = await db.getTotalDataCount();
    
    res.json({
      success: true,
      total: total
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error menghitung total data',
      error: error.message
    });
  }
});

// GET: Statistik agregasi (suhu max/min/avg, nilai max, per bulan)
app.get('/api/sensor/stats', async (req, res) => {
  try {
    const stats = await db.getAggregatedStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error mengambil statistik agregasi',
      error: error.message
    });
  }
});

// GET: Status koneksi
app.get('/api/status', async (req, res) => {
  try {
    const dbConnected = await db.testConnection();
    const totalData = dbConnected ? await db.getTotalDataCount() : 0;
    
    res.json({
      success: true,
      mqtt_connected: mqttClient.connected,
      database_connected: dbConnected,
      broker: mqttBroker,
      database: process.env.DB_NAME,
      data_available: !!latestSensorData.timestamp,
      total_history_memory: sensorHistory.length,
      total_data_database: totalData
    });
  } catch (error) {
    res.json({
      success: false,
      mqtt_connected: mqttClient.connected,
      database_connected: false,
      error: error.message
    });
  }
});

// Serve halaman utama
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== START SERVER =====
app.listen(PORT, async () => {
  console.log('\n🚀 Server berjalan di port:', PORT);
  console.log(`📍 URL: http://localhost:${PORT}`);
  
  // Test koneksi database
  console.log('\n� Mengecek koneksi database...');
  await db.testConnection();
  
  console.log('\n📋 API Endpoints:');
  console.log(`   GET  /api/sensor/latest           - Data sensor terbaru (dari DB)`);
  console.log(`   GET  /api/sensor/latest-realtime  - Data sensor terbaru (dari memori)`);
  console.log(`   GET  /api/sensor/history          - Riwayat data sensor (dari DB)`);
  console.log(`   GET  /api/sensor/history-realtime - Riwayat data sensor (dari memori)`);
  console.log(`   GET  /api/sensor/date             - Data berdasarkan tanggal`);
  console.log(`   GET  /api/sensor/total            - Total data di database`);
  console.log(`   GET  /api/sensor/stats            - Statistik agregasi (max/min/avg/month)`);
  console.log(`   POST /api/relay/command           - Kirim perintah relay`);
  console.log(`   GET  /api/status                  - Status koneksi\n`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n⏹️  Menutup koneksi...');
  mqttClient.end();
  process.exit();
});
