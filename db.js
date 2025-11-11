const mysql = require('mysql2/promise');
require('dotenv').config();

// Konfigurasi koneksi database
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'utsiot',
  port: parseInt(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

// Buat connection pool
const pool = mysql.createPool(dbConfig);

// Fungsi untuk test koneksi
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Database terhubung:', process.env.DB_NAME);
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Database gagal terhubung:', error.message);
    return false;
  }
}

// Fungsi untuk insert data sensor ke database
async function insertSensorData(suhu, humidity, lux, relay = 'false') {
  try {
    const query = `
      INSERT INTO data_sensor (suhu, humidity, lux, timestamp, relay)
      VALUES (?, ?, ?, NOW(), ?)
    `;
    
    const [result] = await pool.execute(query, [suhu, humidity, lux, relay]);
    console.log(`💾 Data tersimpan ke database (ID: ${result.insertId})`);
    return result;
  } catch (error) {
    console.error('❌ Error insert data:', error.message);
    throw error;
  }
}

// Fungsi untuk mengambil data sensor terbaru
async function getLatestSensorData(limit = 10) {
  try {
    // Pastikan limit adalah integer
    const safeLimit = parseInt(limit) || 10;
    
    const query = `
      SELECT id, suhu, humidity, lux, relay, timestamp
      FROM data_sensor
      ORDER BY timestamp DESC
      LIMIT ${safeLimit}
    `;
    
    const [rows] = await pool.query(query);
    return rows;
  } catch (error) {
    console.error('❌ Error get data:', error.message);
    throw error;
  }
}

// Fungsi untuk mengambil data dengan filter tanggal
async function getSensorDataByDate(startDate, endDate, limit = 100) {
  try {
    // Pastikan limit adalah integer
    const safeLimit = parseInt(limit) || 100;
    
    const query = `
      SELECT id, suhu, humidity, lux, relay, timestamp
      FROM data_sensor
      WHERE timestamp BETWEEN ? AND ?
      ORDER BY timestamp DESC
      LIMIT ${safeLimit}
    `;
    
    const [rows] = await pool.execute(query, [startDate, endDate]);
    return rows;
  } catch (error) {
    console.error('❌ Error get data by date:', error.message);
    throw error;
  }
}

// Fungsi untuk menghitung total data
async function getTotalDataCount() {
  try {
    const query = `SELECT COUNT(*) as total FROM data_sensor`;
    const [rows] = await pool.execute(query);
    return rows[0].total;
  } catch (error) {
    console.error('❌ Error get total:', error.message);
    throw error;
  }
}

// Fungsi untuk mendapatkan statistik agregasi (seperti screenshot)
async function getAggregatedStats() {
  try {
    // Query untuk suhu max, min, rata-rata
    const statsQuery = `
      SELECT 
        MAX(suhu) as suhumax,
        MIN(suhu) as suhumin,
        AVG(suhu) as suhurata
      FROM data_sensor
    `;
    
    // Query untuk data dengan nilai suhu_max dan humid_max (2 record teratas)
    const maxValuesQuery = `
      SELECT 
        id as idx,
        suhu as suhun,
        humidity as humid,
        lux as kecerahan,
        timestamp
      FROM data_sensor
      ORDER BY suhu DESC, humidity DESC
      LIMIT 2
    `;
    
    // Query untuk agregasi per bulan-tahun
    const monthYearQuery = `
      SELECT 
        CONCAT(MONTH(month), '-', YEAR(year)) as month_year,
        year,
        month
      FROM data_sensor
      WHERE month IS NOT NULL AND year IS NOT NULL
      GROUP BY year, month
      ORDER BY year DESC, month DESC
      LIMIT 2
    `;
    
    // Eksekusi semua query
    const [statsRows] = await pool.query(statsQuery);
    const [maxValuesRows] = await pool.query(maxValuesQuery);
    const [monthYearRows] = await pool.query(monthYearQuery);
    
    // Format hasil seperti screenshot
    const result = {
      suhumax: statsRows[0].suhumax,
      suhumin: statsRows[0].suhumin,
      suhurata: parseFloat(statsRows[0].suhurata).toFixed(2),
      nilai_suhu_max_humid_max: maxValuesRows.map(row => ({
        idx: row.idx,
        suhun: row.suhun,
        humid: row.humid,
        kecerahan: row.kecerahan,
        timestamp: row.timestamp
      })),
      month_year_max: monthYearRows.map(row => ({
        month_year: row.month_year
      }))
    };
    
    return result;
  } catch (error) {
    console.error('❌ Error get aggregated stats:', error.message);
    throw error;
  }
}

module.exports = {
  pool,
  testConnection,
  insertSensorData,
  getLatestSensorData,
  getSensorDataByDate,
  getTotalDataCount,
  getAggregatedStats
};
