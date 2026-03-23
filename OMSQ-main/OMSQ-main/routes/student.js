const express = require('express');
const router = express.Router();
const Progress = require('../models/Progress');
const Attendance = require('../models/Attendance');
const Announcement = require('../models/Announcement');
const Notes = require('../models/notes');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const challange = require('../models/challenge');

// ✅ Middleware: Only allow students
const isStudent = (req, res, next) => {
    if (req.session.user && req.session.user.role === 'student') {
        return next();
    }
    return res.redirect('/login');
};

// ✅ Student Dashboard
router.get('/dashboard', isStudent, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
        const progress = await Progress.find({ studentName: req.session.user.name })
            .sort({ date: -1 })
            .limit(5);

        const notes = await Notes.find({ studentName: req.session.user.name })
            .sort({ date: -1 })
            .limit(5);


        res.render('student/dashboard', {
            user: req.session.user,
            progress,
            notes,
            announcements
        });
    } catch (err) {
        console.error('Error fetching dashboard data:', err);
        res.redirect('/login');
    }
});

// ✅ Full Progress Page
router.get('/progress', isStudent, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
        const progress = await Progress.find({ studentName: req.session.user.name })
            .sort({ date: -1 });

        res.render('student/progress', {
            user: req.session.user,
            progress,
            announcements
        });
    } catch (err) {
        console.error('Error fetching progress:', err);
        res.redirect('/student/dashboard');
    }
});

router.get('/challange', isStudent, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
        const challenge = await challange.find({ studentName: req.session.user.name })
            .sort({ date: -1 });

        res.render('student/challenge', {
            user: req.session.user,
            challenge,
            announcements
        });
    } catch (err) {
        console.error('Error fetching challange:', err);
        res.redirect('/student/dashboard');
    }
});

// ✅ Full Notes Page
router.get('/notes', isStudent, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
        const notes = await Notes.find({ studentName: req.session.user.name })
            .sort({ date: -1 });

        res.render('student/notes', {
            user: req.session.user,
            notes,
            announcements
        });
    } catch (err) {
        console.error('Error fetching notes:', err);
        res.redirect('/student/dashboard');
    }
});

// ✅ Attendance Page
router.get('/attendance', isStudent, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
        const attendance = await Attendance.find({ name: req.session.user.name })
            .sort({ date: -1 });

        res.render('student/attendance', {
            user: req.session.user,
            attendance,
            announcements
        });
    } catch (err) {
        console.error('Error fetching attendance:', err);
        res.redirect('/student/dashboard');
    }
});

router.get('/exams', async (req, res) => {
  const user = req.session.user;
  
  if (!user || user.role !== 'student') {
    return res.redirect('/login'); // or any unauthorized page
  }

  const studentName = user.name;

  const results = await ExamResult.find({ studentName });
  const exams = await Exam.find();

  const studentExams = results.map(result => {
    const exam = exams.find(e => e._id.equals(result.examId));
    return {
      name: exam?.name || 'غير معروف',
      total: exam?.totalMark || '؟',
      mark: result.mark
    };
  });

  res.render('student/exams', { studentExams, studentName });
});

module.exports = router;
