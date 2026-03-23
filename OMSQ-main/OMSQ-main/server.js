require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const path = require('path');
const connectDB = require('./config/db');
const MongoStore = require('connect-mongo');
const Announcement = require('./models/Announcement');
const config = require('./config.json');

const startAutoCheck = require('./autoCompletionChecker'); // adjust path
startAutoCheck(); // starts checking every second


const app = express();

// Connect to MongoDB
connectDB();


// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: process.env.SESSION_SECRET || config.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGO_URI || config.MONGO_URI }),
    cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));

// EJS Setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Routes
app.get('/', async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
    res.render('index', {user: req.session.user, announcements}); // عرض الصفحة الرئيسية مباشرة
});
app.get('/announcement/:id', async (req, res) => {
  const announcement = await Announcement.findById(req.params.id);
  const announcements = await Announcement.find().sort({ date: -1 });
  if (!announcement) return res.redirect('/');

  res.render('announcement', { announcement, user: req.session.user, announcements });
});
app.get('/announcements', async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ date: -1 }); // newest first
    res.render('announcements', {
      user: req.session.user,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('حدث خطأ أثناء تحميل الإعلانات.');
  }
});


app.use('/', require('./routes/auth'));
app.use('/admin', require('./routes/admin'));
app.use('/teacher', require('./routes/teacher'));
app.use('/student', require('./routes/student'));

const PORT = process.env.PORT || config.PORT;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));