const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const userpath = require('./Routes/userRoute');
const postpath = require('./Routes/postRoute');

const app = express();

app.use(cors());
app.use(express.json());
app.use(userpath);
app.use(postpath);

mongoose.connect('mongodb://localhost:27017/insta').then(() => {
  console.log('Connected to MongoDB');
}).catch((err) => {
  console.error('Error connecting to MongoDB:', err);
});

app.listen(5000, () => {
  console.log('Server is running on port 5000');
});