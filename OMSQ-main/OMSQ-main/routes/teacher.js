const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const Announcement = require('../models/Announcement');
const Notes = require('../models/notes');
const Student = require('../models/student');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');

const isTeacherOrAdmin = (req, res, next) => {
  if (req.session.user?.role === 'teacher' || req.session.user?.role === 'admin') return next();
  res.redirect('/login');
};
const isTeacher = (req, res, next) => {
  if (req.session.user?.role === 'teacher') return next();
  res.redirect('/login');
};


router.get('/dashboard', isTeacherOrAdmin, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    const students = await User.find({ role: 'student' });

  students.sort((a, b) => {
  const classA = a.className || '';
  const classB = b.className || '';
  return classA.localeCompare(classB, 'ar', { numeric: true });
  });

    res.render('teacher/dashboard', {user: req.session.user, students, announcements });
});

router.get('/create-student', isTeacher, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    res.render('teacher/create-student', {user: req.session.user, announcements});
});

router.post('/create-student', isTeacher, async (req, res) => {
  try {
    const { name, userId } = req.body;

    if (!name) {
      return res.status(400).send('الاسم مطلوب');
    }

    const newStudent = new User({
      userId: userId?.trim() || null,  // allow null userId
      name: name.trim(),
      role: 'student',
      password: null
    });

    await newStudent.save();
    res.redirect('/teacher/dashboard');
  } catch (err) {
    console.error('Error creating student:', err);
    res.status(500).send('حدث خطأ أثناء إنشاء الطالب');
  }
});


router.get('/attendance', isTeacher, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
    const students = await User.find({ role: 'student' });

    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
    });


    res.render('teacher/attendance', {
      user: req.session.user,
      students
    });
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard', {user: req.session.user, announcements});
  }
});

router.post('/attendance', isTeacher, async (req, res) => {
  try {
    const students = await User.find({ role: 'student' });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    // Remove existing attendance records for today
    await Attendance.deleteMany({
      role: 'student',
      date: { $gte: todayStart, $lt: todayEnd }
    });

    for (const student of students) {
      const key = `status_${student.name}`;
      const status = req.body[key] === 'present' ? 'present' : 'absent';

      const attendance = new Attendance({
        userId: student.userId || null,
        name: student.name,
        role: 'student',
        status,
        date: new Date()
      });

      await attendance.save();
    }

    res.redirect('/teacher/dashboard');
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/attendance');
  }
});

router.get('/absents', isTeacher, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const absentRecords = await Attendance.find({
      role: 'student',
      status: 'absent',
      date: { $gte: todayStart, $lt: todayEnd }
    });

    const absentNames = absentRecords.map(r => r.name);
    const absentStudents = await User.find({ name: { $in: absentNames } });

    absentStudents.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
    });

    res.render('teacher/absents', {
      user: req.session.user,
      students: absentStudents,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard');
  }
});

router.post('/absents', isTeacher, async (req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    // Get all absent students today
    const absentRecords = await Attendance.find({
      role: 'student',
      status: 'absent',
      date: { $gte: todayStart, $lt: todayEnd }
    });

    // Loop through them and update status if checkbox is checked
    for (const record of absentRecords) {
      const checkboxKey = `status_${record.name}`;
      const isNowPresent = req.body[checkboxKey] === 'late';

      if (isNowPresent) {
        await Attendance.findOneAndUpdate(
          {
            name: record.name,
            role: 'student',
            date: { $gte: todayStart, $lt: todayEnd }
          },
          { status: 'late' }
        );
      }
    }

    res.redirect('/teacher/dashboard');
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/absents');
  }
});


router.get('/progress', isTeacher, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  try {
    const students = await User.find({ role: 'student' });
//  const students = await Student.find({ assignedTeacher: req.session.user.name });
    const selectedStudentName = req.query.student || '';
    let selectedStudentClass = '';

    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' });
    });

    if (selectedStudentName) {
      const selectedStudent = await User.findOne({ name: selectedStudentName });
      selectedStudentClass = selectedStudent?.className || '';
    }

    let studentProgress = [];
    if (selectedStudentName) {
      studentProgress = await Progress.find({ studentName: selectedStudentName }).sort({ date: -1 });
    }

    // Prepare takenRanges from progress entries to pass to template
    const takenRanges = {};
    studentProgress.forEach(entry => {
      // entry.dropdown1 = surah, dropdown2 = from ayah, dropdown3 = to ayah
      const surah = entry.dropdown1;
      const from = parseInt(entry.dropdown2, 10);
      const to = parseInt(entry.dropdown3, 10);
      if (surah && !isNaN(from) && !isNaN(to)) {
        if (!takenRanges[surah]) takenRanges[surah] = [];
        takenRanges[surah].push({ from, to });
      }
    });

    res.render('teacher/progress', {
      user: req.session.user,
      students,
      selectedStudentName,
      studentProgress,
      selectedStudentClass,
      takenRanges,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard');
  }
});

router.post('/progress', isTeacher, async (req, res) => {
  const {
    studentName,
    dropdown1,  // surah
    dropdown2,  // from ayah
    dropdown3,  // to ayah
    rating,
    progress    // optional notes
  } = req.body;

  try {
    // Find student by name
    const student = await User.findOne({ name: studentName, role: 'student' });

    if (!student) {
      console.warn(`Student "${studentName}" not found.`);
      return res.redirect('/teacher/progress');
    }

    // Compose a readable summary string for progress field, in case you want to show this text somewhere
    const progressSummary = `السورة: ${dropdown1} | من الآية: ${dropdown2} | إلى الآية: ${dropdown3} | التقييم: ${rating}` +
      (progress ? `\nملاحظات إضافية:\n${progress}` : '');

    // Create a new progress entry with the detailed dropdown fields separately
    const newProgress = new Progress({
      studentId: student.userId,
      studentName: student.name,
      teacherName: req.session.user.name,
      dropdown1,
      dropdown2,
      dropdown3,
      rating,
      progress: progressSummary,
      role: req.session.user.role,
      date: new Date()
    });

    await newProgress.save();
    res.redirect(`/teacher/progress?student=${encodeURIComponent(studentName)}`);
  } catch (err) {
    console.error('Error saving progress:', err);
    res.redirect('/teacher/dashboard');
  }
});

router.get('/notes', isTeacher, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });

  try {
    const students = await User.find({ role: 'student' });
    const selectedStudentName = req.query.student || '';

    students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));

    let studentNotes = [];
    if (selectedStudentName) {
      studentNotes = await Notes.find({ studentName: selectedStudentName }).sort({ date: -1 });
    }

    res.render('teacher/notes', {
      user: req.session.user,
      students,
      selectedStudentName,
      studentNotes,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard');
  }
});


router.post('/notes', isTeacher, async (req, res) => {
  const { studentName, notes } = req.body;

  try {
    const student = await User.findOne({ name: studentName, role: 'student' });

    const newNotes = new Notes({
      user: req.session.user,
      studentId: student?.userId || null,
      studentName,
      teacherName: req.session.user.name,
      notes,
      role: req.session.user.role,
      date: new Date()
    });

    await newNotes.save();
    res.redirect(`/teacher/notes?student=${encodeURIComponent(studentName)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard');
  }
});



// قائمة الحضور للمعلم
router.get('/attendance-list', isTeacher, async (req, res) => {
const announcements = await Announcement.find().sort({ date: -1 });

    try {
    const attendance = await Attendance.find().sort({ date: -1 });
    const students = await User.find({ role: 'student' });

    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
    });

    const attendanceByDate = attendance.reduce((acc, record) => {
      const dateStr = record.date.toISOString().split('T')[0];
      if (!acc[dateStr]) acc[dateStr] = {};
      acc[dateStr][record.name] = record.status; // Use student name as key
      return acc;
    }, {});

    res.render('teacher/attendance-list', {
      user: req.session.user,
      dates: Object.keys(attendanceByDate).reverse(),
      attendance: attendanceByDate,
      students
    });
  } catch (err) {
    console.error(err);
    res.redirect('/teacher/dashboard', {announcements});
  }
});

module.exports = router;