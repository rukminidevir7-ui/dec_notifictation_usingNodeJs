const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();

app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));

app.use(express.json());

// Correct way to link routes
app.use('/', require('./src/routes/authRoutes'));
app.use('/api/leave', require('./src/routes/leaveRoutes')); // Added require() here

app.listen(process.env.PORT, () => {
  console.log(`Server running on http://localhost:${process.env.PORT}`);
});