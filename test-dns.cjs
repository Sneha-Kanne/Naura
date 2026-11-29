/**
 * DNS/SRV resolution check for the MongoDB SRV connection string.
 *
 * Reads `MONGODB_URI` from the environment (loaded from `.env` via dotenv).
 * Optionally forces Google DNS to test whether local DNS is the blockage:
 *   set FORCE_GOOGLE_DNS=1
 *
 * Usage:  node test-dns.cjs
 */
require('dotenv').config();
const dns = require('dns');
const mongoose = require('mongoose');

const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error('MONGODB_URI is not set. Add it to your .env file.');
  process.exit(1);
}

if (process.env.FORCE_GOOGLE_DNS === '1') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

async function test() {
  try {
    console.log('DNS Servers:', dns.getServers());
    console.log('Connecting to MongoDB...');
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log('Connected successfully!');
    await mongoose.connection.close();
  } catch (err) {
    console.error('Connection failed:', err.message);
  } finally {
    process.exit();
  }
}

test();
