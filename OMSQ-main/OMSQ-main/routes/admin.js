const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');
const { storage } = require('../config/cloudinary');
const upload = multer({ storage });
const transporter = require('../config/emailConfig');


const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const challange = require('../models/challenge');
const Notes = require('../models/notes');
const Announcement = require('../models/Announcement');
const Student = require('../models/student');
const Card = require('../models/Card');
const Payment = require('../models/Payment');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');

const uploadstudents = multer({ storage: multer.memoryStorage() });



const isAdmin = (req, res, next) => {
  if (req.session.user?.role === 'admin') return next();
  res.redirect('/login');
};

router.get('/dashboard', async (req, res) => {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.redirect('/login');
  }

  const teachers = await User.find({ role: 'teacher' });
  const students = await User.find({ role: 'student' });
  const announcements = await Announcement.find().sort({ date: -1 }).limit(5);

  students.sort((a, b) => {
  const classA = a.className || '';
  const classB = b.className || '';
  return classA.localeCompare(classB, 'ar', { numeric: true });
  });


  res.render('admin/dashboard', {
    user: req.session.user,
    teachers,
    students,
    announcements
  });
});

router.get('/create-teacher', isAdmin, async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
  res.render('admin/create-teacher', {announcements, user: req.session.user} );
});

router.post('/create-teacher', async (req, res) => {
  try {
    const { name, userId } = req.body;
    const hashedPassword = await bcrypt.hash("OMSQ@teacher", 10);

    if (!name || !userId) {
      return res.status(401).render('admin/create-teacher', {
        error: 'الاسم ورقم الهاتف مطلوبين'
      });
    }

    const newTeacher = new User({
      userId: userId.trim(),
      name: name.trim(),
      role: 'teacher',
      password: hashedPassword
    });

    await newTeacher.save();
    res.redirect('/admin/create-teacher');
  } catch (err) {
    console.error(err);
    res.status(401).render('admin/create-teacher', {
      error: 'حدث خطأ أثناء إنشاء المعلم'
    });
  }
});

router.get('/create-student', isAdmin, async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
  res.render('admin/create-student', {announcements, user: req.session.user});
});

router.post('/create-student', isAdmin, async (req, res) => {
  try {
    const { name, className, userId } = req.body;

    if (!name) {
      return res.status(400).send('الاسم مطلوب');
    }

    const newStudent = new User({
      userId: userId?.trim() || null,  // allow null userId
      name: name.trim(),
      className: String(className),
      role: 'student',
      password: null
    });

    await newStudent.save();
    res.redirect('/admin/create-student');
  } catch (err) {
    console.error('Error creating student:', err);
    res.status(401).render('admin/create-student', {
        error: 'حدث خطأ أثناء إنشاء الطالب'
    });
  }
});

router.post('/delete-user', isAdmin, async (req, res) => {
  try {
    await User.deleteOne({ name: req.body.name });
    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});



// ✅ Upload Excel and create students
router.get('/upload-students', isAdmin, async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
  res.render('admin/upload-students', {announcements, user: req.session.user}); // you'll create this view
});

router.post('/upload-students', isAdmin, uploadstudents.single('file'), async (req, res) => {
    try {
        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const data = xlsx.utils.sheet_to_json(sheet, { header: 1 });

        // Expecting [name, phone] format in each row (skip header)
        for (let i = 0; i < data.length; i++) {
            const [name, className, userId] = data[i];
            if (!name) continue;

            try {
                await User.create({
                    name: String(name),
                    className: String(className),
                    userId: String(userId),
                    role: 'student',
                    password: null
                });
            } catch (err) {
                console.log(`Skipped duplicate or invalid: ${name} - ${className} - ${userId}`);
            }
        }

        res.redirect('/admin/dashboard');
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).send('فشل تحميل الملف.');
    }
});

// Show all students for attendance marking
router.get('/attendance', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  try {
    const students = await User.find({ role: 'student' });
    
    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
    });

    res.render('admin/attendance', {
      user: req.session.user,
      students,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

// Submit attendance
router.post('/attendance', isAdmin, async (req, res) => {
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

    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/attendance');
  }
});

router.get('/absents', isAdmin, async (req, res) => {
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

    res.render('admin/absents', {
      user: req.session.user,
      students: absentStudents,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.post('/absents', isAdmin, async (req, res) => {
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

    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/absents');
  }
});

router.get('/progress', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  try {
    const students = await User.find({ role: 'student' });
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

    res.render('admin/progress', {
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
    res.redirect('/admin/dashboard');
  }
});

router.post('/progress', isAdmin, async (req, res) => {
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
      return res.redirect('/admin/progress');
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
    res.redirect(`/admin/progress?student=${encodeURIComponent(studentName)}`);
  } catch (err) {
    console.error('Error saving progress:', err);
    res.redirect('/admin/dashboard');
  }
});

router.post('/progress/delete/:id', isAdmin, async (req, res) => {
  const progressId = req.params.id;
  try {
    await Progress.findByIdAndDelete(progressId);
    res.redirect(`/admin/progress?student=${encodeURIComponent(req.query.student || '')}`);
  } catch (err) {
    console.error('Error deleting progress:', err);
    res.redirect('/admin/dashboard');
  }
});

router.get('/challange', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  try {
    const students = await User.find({ role: 'student' });
    const selectedStudentName = req.query.student || '';
    let selectedStudentClass = '';

    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' });
    });

    if (selectedStudentName) {
      const selectedStudent = await User.findOne({ name: selectedStudentName });
      selectedStudentClass = selectedStudent?.className || '';
    }

    let studentChallenge = [];
    if (selectedStudentName) {
      studentChallenge = await challange.find({ studentName: selectedStudentName }).sort({ date: -1 });
    }

    // Prepare takenRanges from challenge entries to pass to template
    const takenRanges = {};
    studentChallenge.forEach(entry => {
      // entry.dropdown1 = surah, dropdown2 = from ayah, dropdown3 = to ayah
      const surah = entry.dropdown1;
      const from = parseInt(entry.dropdown2, 10);
      const to = parseInt(entry.dropdown3, 10);
      if (surah && !isNaN(from) && !isNaN(to)) {
        if (!takenRanges[surah]) takenRanges[surah] = [];
        takenRanges[surah].push({ from, to });
      }
    });

    res.render('admin/challenge', {
      user: req.session.user,
      students,
      selectedStudentName,
      studentChallenge,
      selectedStudentClass,
      takenRanges,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.post('/challange', isAdmin, async (req, res) => {
  const {
    studentName,
    dropdown1,  // surah
    dropdown2,  // from ayah
    dropdown3,  // to ayah
    rating,
    Challenge    // optional notes
  } = req.body;

  try {
    // Find student by name
    const student = await User.findOne({ name: studentName, role: 'student' });

    if (!student) {
      console.warn(`Student "${studentName}" not found.`);
      return res.redirect('/admin/challange');
    }

    // Compose a readable summary string for challenge field, in case you want to show this text somewhere
    const challengeSummary = `السورة: ${dropdown1} | من الآية: ${dropdown2} | إلى الآية: ${dropdown3} | التقييم: ${rating}` +
      (Challenge ? `\nملاحظات إضافية:\n${Challenge}` : '');

    // Create a new Challenge entry with the detailed dropdown fields separately
    const newChallenge = new challange({
      studentId: student.userId,
      studentName: student.name,
      teacherName: req.session.user.name,
      dropdown1,
      dropdown2,
      dropdown3,
      rating,
      Challenge: challengeSummary,
      role: req.session.user.role,
      date: new Date()
    });

    await newChallenge.save();
    res.redirect(`/admin/challange?student=${encodeURIComponent(studentName)}`);
  } catch (err) {
    console.error('Error saving challange:', err);
    res.redirect('/admin/dashboard');
  }
});

// Show edit challenge page
router.get('/challenge/edit/:id', isAdmin, async (req, res) => {
  try {
    const challenge = await challange.findById(req.params.id);
    const announcements = await Announcement.find().sort({ date: -1 });

    if (!challenge) return res.redirect('/admin/challange-summary');

    res.render('admin/edit-challenge', {
      challenge,
      announcements,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/challange-summary');
  }
});

// Handle edit challenge
router.post('/challenge/edit/:id', isAdmin, async (req, res) => {
  try {
    const { dropdown2, dropdown3 } = req.body;

    const challenge = await challange.findById(req.params.id);

    const dropdown1 = challenge.dropdown1;
    const rating = challenge.rating;

    const challengeSummary = `السورة: ${dropdown1} | من الآية: ${dropdown2} | إلى الآية: ${dropdown3} | التقييم: ${rating}`;

    await challange.findByIdAndUpdate(req.params.id, { dropdown2, dropdown3, Challenge:challengeSummary });
    res.redirect('/admin/challange-summary');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/challange-summary');
  }
});


router.post('/challenge/delete/:id', isAdmin, async (req, res) => {
  const challengeId = req.params.id;
  try {
    await challange.findByIdAndDelete(challengeId);
    res.redirect(`/admin/challange?student=${encodeURIComponent(req.query.student || '')}`);
  } catch (err) {
    console.error('Error deleting challenge:', err);
    res.redirect('/admin/dashboard');
  }
});

router.post('/notes/delete/:id', isAdmin, async (req, res) => {
  const noteId = req.params.id;
  try {
    await Notes.findByIdAndDelete(noteId);
    res.redirect(`/admin/notes?student=${encodeURIComponent(req.query.student || '')}`);
  } catch (err) {
    console.error('Error deleting notes:', err);
    res.redirect('/admin/dashboard');
  }
});


router.get('/notes', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  try {
    const students = await User.find({ role: 'student' });
    const selectedStudentName = req.query.student || ''; // Always defined, default to empty

    students.sort((a, b) => {
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
    });

    let studentNotes = [];
    if (selectedStudentName) {
      studentNotes = await Notes.find({ studentName: selectedStudentName }).sort({ date: -1 });
    }

    res.render('admin/notes', {
      user: req.session.user,
      students,
      selectedStudentName,
      studentNotes,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.post('/notes', isAdmin, async (req, res) => {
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
    res.redirect(`/admin/notes?student=${encodeURIComponent(studentName)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.get('/all-notes', isAdmin, async (req, res) => {
  try {
    const notes = await Notes.find().sort({ date: -1 });
    const announcements = await Announcement.find().sort({ date: -1 });

    res.render('admin/all-notes', {
      user: req.session.user,
      notes,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

// Delete note
router.post('/all-notes/delete/:id', isAdmin, async (req, res) => {
  try {
    await Notes.findByIdAndDelete(req.params.id);
    res.redirect('/admin/all-notes');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/all-notes');
  }
});

// Show edit note page
router.get('/all-notes/edit/:id', isAdmin, async (req, res) => {
  try {
    const note = await Notes.findById(req.params.id);
    const announcements = await Announcement.find().sort({ date: -1 });

    if (!note) return res.redirect('/admin/all-notes');

    res.render('admin/edit-note', {
      note,
      announcements,
      user: req.session.user
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/all-notes');
  }
});

// Handle edit note
router.post('/all-notes/edit/:id', isAdmin, async (req, res) => {
  try {
    const { notes } = req.body;
    await Notes.findByIdAndUpdate(req.params.id, { notes });
    res.redirect('/admin/all-notes');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/all-notes');
  }
});

router.get('/attendance-list', isAdmin, async (req, res) => {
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

    res.render('admin/attendance-list', {
      user: req.session.user,
      dates: Object.keys(attendanceByDate).reverse(),
      attendance: attendanceByDate,
      students,
      announcements
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.get('/edit-student/:id', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
    try {
        const student = await User.findById(req.params.id);
        if (!student || student.role !== 'student') {
            return res.redirect('/admin/dashboard');
        }
        res.render('admin/edit-student', { student, announcements, user: req.session.user });
    } catch (err) {
        console.error(err);
        res.redirect('/admin/dashboard');
    }
});

router.post('/edit-student/:id', isAdmin, async (req, res) => {
    try {
        const { name, userId, className } = req.body;

        const user = await User.findById(req.params.id);
        if (!user) return res.redirect('/admin/dashboard');

        user.name = name.trim();
        user.userId = userId ? userId.trim() : null;

        // Only assign class if role is student
        user.className = user.role === 'student' ? (className?.trim() || null) : null;

        await user.save();
        res.redirect('/admin/dashboard');
    } catch (err) {
        console.error(err);
        res.redirect('/admin/dashboard');
    }
});

router.get('/edit-teacher/:id', isAdmin, async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
    try {
        const teacher = await User.findById(req.params.id);
        if (!teacher || teacher.role !== 'teacher') {
            return res.redirect('/admin/dashboard');
        }
        res.render('admin/edit-teacher', { user: req.session.user, teacher, announcements });
    } catch (err) {
        console.error(err);
        res.redirect('/admin/dashboard');
    }
});

router.post('/edit-teacher/:id', isAdmin, async (req, res) => {
    try {
        const { name, userId } = req.body;

        await User.findByIdAndUpdate(req.params.id, {
            name: name.trim(),
            userId: userId ? userId.trim() : null
        });

        res.redirect('/admin/dashboard');
    } catch (err) {
        console.error(err);
        res.redirect('/admin/dashboard');
    }
});

// ✅ Show Create Announcement Form
router.get('/create-announcement', isAdmin, async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ date: -1 });
    res.render('admin/create-announcement', {
      user: req.session.user,
      announcements // 👈 this line fixes the issue
    });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

// ✅ Create Announcement Handler
router.post('/create-announcement', isAdmin, upload.single('image'), async (req, res) => {
  try {
    const { title, description } = req.body;
    const imageUrl = req.file ? req.file.path : null;
    console.log(req.file); 

    const newAnnouncement = new Announcement({ title, description, imageUrl });
    await newAnnouncement.save();
    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    res.status(500).send('خطأ أثناء إنشاء الإعلان');
  }
});

router.post('/announcement/delete/:id', isAdmin, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return res.status(404).send('Announcement not found');

    // Delete the image if it exists
    if (announcement.imageUrl) {
      const imagePath = path.join(__dirname, '..', 'public', announcement.imageUrl);
      if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
    }

    await Announcement.findByIdAndDelete(req.params.id);
    res.redirect('/admin/dashboard'); // or wherever your admin list page is
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});

// GET assign-students
router.get('/assign-students', isAdmin, async (req, res) => {
  const teachers = await User.find({ role: 'teacher' });
  const selectedTeacherName = req.query.teacherName || '';

  const userStudents = await User.find({ role: 'student' });
  const studentAssignments = await Student.find();

  const assignedMap = {};
  studentAssignments.forEach(s => {
    if (s.assignedTeacher) {
      assignedMap[s.name] = s.assignedTeacher;
    }
  });

  // Only show students not assigned OR assigned to this teacher
  const students = userStudents.filter(user => {
    const assignedTo = assignedMap[user.name];
    return !assignedTo || assignedTo === selectedTeacherName;
  });

  students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));

  res.render('admin/assign-students', {
    teachers,
    students,
    selectedTeacherName,
    assignedMap
  });
});

// POST assign-students
router.post('/assign-students', isAdmin, async (req, res) => {
  try {
    const { teacherName, studentNames } = req.body;

    if (!teacherName) {
      return res.status(400).send('اسم المعلم غير موجود.');
    }

    const selectedNames = Array.isArray(studentNames)
      ? studentNames
      : studentNames ? [studentNames] : [];

    // Unassign all students previously assigned to this teacher
    await Student.updateMany({ assignedTeacher: teacherName }, { $set: { assignedTeacher: null } });

    for (const name of selectedNames) {
      const student = await Student.findOne({ name });

      if (student) {
        // Update existing student record
        student.assignedTeacher = teacherName;
        await student.save();
      } else {
        // Check if user exists and create student record
        const user = await User.findOne({ name, role: 'student' });
        if (user) {
          await Student.create({
            name: user.name,
            userId: user.userId,
            className: user.className || '',
            assignedTeacher: teacherName
          });
        }
      }
    }

    res.redirect(`/admin/assign-students?teacherName=${encodeURIComponent(teacherName)}`);
  } catch (err) {
    console.error('Error assigning students:', err);
    res.status(500).send('حدث خطأ أثناء حفظ التعيينات.');
  }
});

// ✅ API: الإيداع + اسم البطاقة
router.post('/api/deposit', isAdmin, async (req, res) => {
  const { uid, amount, name } = req.body;

  if (!uid || !amount) return res.json({ message: '❌ بيانات ناقصة' });

  let card = await Card.findOne({ uid });

  if (!card) {
    card = new Card({ uid, balance: 0, name: name || 'بطاقة بدون اسم' });
  }

  if (name) card.name = name;
  card.balance += amount;
  await card.save();

  res.json({ message: `✅ تم الإيداع. الرصيد الحالي: ${card.balance.toFixed(2)} ريال.` });
});

// ✅ API: جلب بيانات بطاقة (الاسم + الرصيد)
router.post('/api/card-info', isAdmin, async (req, res) => {
  const { uid } = req.body;

  if (!uid) return res.json({ message: '❌ UID غير موجود' });

  const card = await Card.findOne({ uid });
  if (!card) return res.status(404).json({ message: '❌ البطاقة غير موجودة' });

  res.json({ name: card.name, balance: card.balance });
});

// صفحة إضافة بطاقة جديدة
router.get('/cards/add-card', isAdmin, (req, res) => {
  res.render('cards/add-card');
});

// صفحة تعديل بطاقة
router.get('/cards/edit-card', isAdmin, (req, res) => {
  res.render('cards/edit-card');
});

// API: تعديل البطاقة (اسم / رصيد)
router.post('/api/update-card', isAdmin, async (req, res) => {
  const { uid, name, balance } = req.body;

  if (!uid) return res.json({ message: '❌ UID مفقود' });

  const card = await Card.findOne({ uid });
  if (!card) return res.json({ message: '❌ البطاقة غير موجودة' });

  if (name) card.name = name;
  if (typeof balance === 'number') card.balance = balance;

  await card.save();
  res.json({ message: '✅ تم تحديث بيانات البطاقة بنجاح' });
});

router.get('/cards/dashboard', isAdmin, (req, res) => {
  res.render('cards/dashboard');
});

router.get('/cards', isAdmin, async (req, res) => {
  const cards = await Card.find({});
  res.render('cards/cards', { cards });
});

// GET: Show today's absent students with checkboxes to mark excused
router.get('/excused', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  // Find absent students today
  const absentRecords = await Attendance.find({
    role: 'student',
    status: 'absent',
    date: { $gte: todayStart, $lt: todayEnd }
  });

  const absentNames = absentRecords.map(r => r.name);
  const students = await User.find({ name: { $in: absentNames } });

  students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));

  res.render('admin/excused', {
    user: req.session.user,
    students,
    announcements
  });
});

// POST: Mark checked students as excused
router.post('/excused', isAdmin, async (req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    // Find absent attendance records today
    const absentRecords = await Attendance.find({
      role: 'student',
      status: 'absent',
      date: { $gte: todayStart, $lt: todayEnd }
    });

    // For each absent record, check if checkbox for that student was checked
    for (const record of absentRecords) {
      const checkboxKey = `excuse_${record.name}`;
      if (req.body[checkboxKey] === 'on') {
        // Update status to excused
        await Attendance.findOneAndUpdate(
          {
            name: record.name,
            role: 'student',
            date: { $gte: todayStart, $lt: todayEnd }
          },
          { status: 'excused' }
        );
      }
    }

    res.redirect('/admin/excused');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

router.get('/payments', isAdmin, async (req, res) => {
  const announcements = await Announcement.find().sort({ date: -1 });
  const students = await User.find({ role: 'student' });

  const payments = await Payment.find({});
  const paymentsMap = {};
  payments.forEach(p => paymentsMap[p.studentId] = p.status);

  students.sort((a, b) => {
    return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }); // Arabic-friendly
  });


  res.render('admin/payments', {
    user: req.session.user,
    students,
    paymentsMap,
    announcements
  });
});

router.post('/payments', isAdmin, async (req, res) => {
  const students = await User.find({ role: 'student' });

  for (const student of students) {
    const key = `status_${student._id}`;
    const status = req.body[key] === 'paid' ? 'paid' : 'not_paid';

    const existing = await Payment.findOne({ studentId: student.userId });

    if (existing) {
      existing.status = status;
      await existing.save();
    } else {
      await Payment.create({
        studentId: student.userId,
        studentName: student.name,
        className: student.className,
        status
      });
    }
  }

  res.redirect('/admin/payments');
});

router.get('/progress-summary', isAdmin, async (req, res) => {
  const students = await User.find({ role: 'student' });
  students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));

  const allProgress = await Progress.find({});

  const surahsByClass = {
    '4': ['المطففين', 'الانفطار', 'التكوير', 'عبس', 'النازعات', 'النبأ', 'المرسلات', 'الإنسان', 'القيامة'],
    '5': ['المرسلات', 'الإنسان', 'القيامة', 'المدثر', 'المزمل', 'الجن', 'نوح'],
    '6': ['المدثر', 'المزمل', 'الجن', 'نوح', 'المعارج', 'الحاقة', 'القلم', 'الملك'],
    '7': ['المعارج', 'الحاقة', 'القلم', 'الملك', 'التحريم', 'الطلاق', 'التغابن'],
    '8': ['التحريم', 'الطلاق', 'التغابن', 'المنافقون', 'الجمعة', 'الصف', 'الممتحنة'],
    '9': ['المنافقون', 'الجمعة', 'الصف', 'الممتحنة', 'الحشر', 'المجادلة'],
    '10': [
      'الحشر', 'المجادلة', 'الأحزاب (38-48)', 'النور (58-59)', 'الأنبياء (19-29)', 'الأعراف (194-198)',
      'المائدة (90-93)', 'النساء (22-24)', 'آل عمران (159-164)', 'آل عمران (139-144)', 'آل عمران (102-105)',
      'البقرة (186-187)'
    ]
  };

  const versesBySurah = {
    'المطففين': 36, 'الطارق': 17, 'الانشقاق': 25, 'البروج': 22, 'الانفطار': 19,
    'المرسلات': 50, 'التكوير': 29, 'عبس': 42, 'النبأ': 40, 'النازعات': 46,
    'الإنسان': 31, 'القيامة': 40, 'المدثر': 56, 'المزمل': 20, 'نوح': 28, 'الجن': 28,
    'المعارج': 44, 'الحاقة': 52, 'القلم': 52, 'الملك': 30, 'التحريم': 12, 'الطلاق': 12,
    'التغابن': 18, 'المنافقون': 11, 'الجمعة': 11, 'الصف': 14, 'الممتحنة': 13,
    'الحشر': 24, 'المجادلة': 22,
    'البقرة (186-187)': { from: 186, to: 187 },
    'آل عمران (102-105)': { from: 102, to: 105 },
    'آل عمران (139-144)': { from: 139, to: 144 },
    'آل عمران (159-164)': { from: 159, to: 164 },
    'النساء (22-24)': { from: 22, to: 24 },
    'المائدة (90-93)': { from: 90, to: 93 },
    'الأعراف (194-198)': { from: 194, to: 198 },
    'الأنبياء (19-29)': { from: 19, to: 29 },
    'النور (58-59)': { from: 58, to: 59 },
    'الأحزاب (38-48)': { from: 38, to: 48 }
  };

  const summary = {};

  for (let s of students) {
    const studentProgress = allProgress.filter(p => p.studentName === s.name);
    const rangesBySurah = {};

    studentProgress.forEach(e => {
      const sur = e.dropdown1;
      const f = parseInt(e.dropdown2, 10), t = parseInt(e.dropdown3, 10);
      if (!rangesBySurah[sur]) rangesBySurah[sur] = [];
      rangesBySurah[sur].push({ f, t });
    });

    const statuses = {};
    const surahList = surahsByClass[s.className] || [];

    surahList.forEach(surah => {
      const surahVerses = versesBySurah[surah];
      if (!surahVerses) {
        statuses[surah] = { text: '❌ السورة غير موجودة', color: '#ff0000' };
        return;
      }

      const fromVerse = typeof surahVerses === 'number' ? 1 : surahVerses.from;
      const toVerse = typeof surahVerses === 'number' ? surahVerses : surahVerses.to;
      const totalCount = toVerse - fromVerse + 1;

      const doneSet = new Set();
      (rangesBySurah[surah] || []).forEach(r => {
        for (let i = r.f; i <= r.t; i++) {
          doneSet.add(i);
        }
      });

      if (doneSet.size === 0) {
        statuses[surah] = {
          text: `لم يبدأ بعد`,
          color: '#ff4c4c' // Red
        };
      } else if (doneSet.size >= totalCount) {
        statuses[surah] = {
          text: `تم الحفظ من الآية ${fromVerse} إلى ${toVerse} (مكتملة)`,
          color: '#3ebf3e' // Green
        };
      } else {
        const versesDone = [...doneSet].sort((a, b) => a - b);
        const maxDone = Math.max(...versesDone);
        const next = maxDone + 1;
        statuses[surah] = {
          text: `تم الحفظ من الآية ${fromVerse} إلى ${maxDone} (المتبقي ${next} – ${toVerse})`,
          color: '#f0ad4e' // Yellow-orange
        };
      }
    });

    summary[s.name] = {
      student: s,
      statuses
    };
  }

  res.render('admin/progress-summary', { summary });
});

router.get('/challange-summary', isAdmin, async (req, res) => {
  try {
    const students = await challange.distinct('studentName');
    students.sort((a, b) => a.localeCompare(b, 'ar', { sensitivity: 'base' }));

    const allChallenge = await challange.find({});

    const surahList = ['الكهف']; // You can add more surahs if needed
    const versesBySurah = {
      'الكهف': 110,
    };

    const summary = {};

    for (let studentName of students) {
      const studentChallenge = allChallenge.filter(c => c.studentName === studentName);
      const rangesBySurah = {};

      studentChallenge.forEach(e => {
        const surah = e.dropdown1;
        const f = parseInt(e.dropdown2, 10);
        const t = parseInt(e.dropdown3, 10);
        if (!rangesBySurah[surah]) rangesBySurah[surah] = [];
        rangesBySurah[surah].push({ f, t });
      });

      const statuses = {};

      surahList.forEach(surah => {
        const totalVerses = versesBySurah[surah];
        const fromVerse = 1;
        const toVerse = totalVerses;
        const totalCount = toVerse - fromVerse + 1;

        const doneSet = new Set();
        (rangesBySurah[surah] || []).forEach(r => {
          for (let i = r.f; i <= r.t; i++) {
            doneSet.add(i);
          }
        });

        if (doneSet.size === 0) {
          statuses[surah] = {
            text: `لم يبدأ بعد`,
            color: '#ff4c4c', // Red
          };
        } else if (doneSet.size >= totalCount) {
          statuses[surah] = {
            text: `تم الحفظ من الآية ${fromVerse} إلى ${toVerse} (مكتملة)`,
            color: '#28a745', // Green
          };
        } else {
          const versesDone = [...doneSet].sort((a, b) => a - b);
          const maxDone = Math.max(...versesDone);
          const nextStart = maxDone + 1;
          statuses[surah] = {
            text: `تم الحفظ من الآية ${fromVerse} إلى ${maxDone} (المتبقي ${nextStart} – ${toVerse})`,
            color: '#ffc107', // Yellow
          };
        }
      });

      summary[studentName] = {
        studentName,
        statuses,
      };
    }

    res.render('admin/challenge-summary', { summary });

  } catch (err) {
    console.error('Error in challange-summary:', err);
    res.redirect('/admin/dashboard');
  }
});

// Show exam list and options
router.get('/exams', async (req, res) => {
  const exams = await Exam.find().sort({ date: -1 });
  res.render('admin/exams', { exams });
});

// Page to add exam
router.get('/exams/add', (req, res) => {
  res.render('admin/exams-add');
});

router.post('/exams/add', async (req, res) => {
  const { name, totalMark } = req.body;
  await Exam.create({ name, totalMark });
  res.redirect('/admin/exams');
});

// View & submit marks
router.get('/exams/:id', async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  const students = await User.find({ role: 'student' });
  students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));
  const results = await ExamResult.find({ examId: exam._id });

  const resultMap = {};
  results.forEach(r => resultMap[r.studentName] = r.mark);

  res.render('admin/exam-marks', { exam, students, resultMap });
});

router.post('/exams/:id', async (req, res) => {
  const examId = req.params.id;
  const exam = await Exam.findById(examId);
  await ExamResult.deleteMany({ examId });

  for (let [studentName, mark] of Object.entries(req.body)) {
    if (!isNaN(mark)) {
      await ExamResult.create({ examId, studentName, mark: parseFloat(mark) });
    }
  }

  res.redirect(`/admin/exams/${examId}`);
});

router.get('/all-exams', async (req, res) => {
  const exams = await Exam.find({});
  const results = await ExamResult.find({});
  const students = await User.find({ role: 'student' }); // or filter as needed
  students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));
  
  const summary = students.map(student => {
    const studentResults = results.filter(r => r.studentName === student.name);
    return {
      studentName: student.name,
      exams: exams.map(exam => {
        const result = studentResults.find(r => r.examId.toString() === exam._id.toString());
        return {
          examName: exam.name,
          fullMark: exam.totalMark,
          mark: result ? result.mark : null
        };
      })
    };
  });

  res.render('admin/all-exams', { summary });
});

router.get('/end-progress-summary', isAdmin, async (req, res) => {
  try {
    const students = await User.find({ role: 'student' });
    students.sort((a, b) => a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' }));

    const allProgress = await Progress.find({});

    const surahsByClass = {
      '4': ['المطففين', 'الانفطار', 'التكوير', 'عبس', 'النازعات', 'النبأ', 'المرسلات', 'الإنسان', 'القيامة'],
      '5': ['المرسلات', 'الإنسان', 'القيامة', 'المدثر', 'المزمل', 'الجن', 'نوح'],
      '6': ['المدثر', 'المزمل', 'الجن', 'نوح', 'المعارج', 'الحاقة', 'القلم', 'الملك'],
      '7': ['المعارج', 'الحاقة', 'القلم', 'الملك', 'التحريم', 'الطلاق', 'التغابن'],
      '8': ['التحريم', 'الطلاق', 'التغابن', 'المنافقون', 'الجمعة', 'الصف', 'الممتحنة'],
      '9': ['المنافقون', 'الجمعة', 'الصف', 'الممتحنة', 'الحشر', 'المجادلة'],
      '10': [
        'الحشر', 'المجادلة', 'الأحزاب (38-48)', 'النور (58-59)', 'الأنبياء (19-29)', 'الأعراف (194-198)',
        'المائدة (90-93)', 'النساء (22-24)', 'آل عمران (159-164)', 'آل عمران (139-144)', 'آل عمران (102-105)',
        'البقرة (186-187)'
      ]
    };

    const versesBySurah = {
      'المطففين': 36, 'الطارق': 17, 'الانشقاق': 25, 'البروج': 22, 'الانفطار': 19,
      'المرسلات': 50, 'التكوير': 29, 'عبس': 42, 'النبأ': 40, 'النازعات': 46,
      'الإنسان': 31, 'القيامة': 40, 'المدثر': 56, 'المزمل': 20, 'نوح': 28, 'الجن': 28,
      'المعارج': 44, 'الحاقة': 52, 'القلم': 52, 'الملك': 30, 'التحريم': 12, 'الطلاق': 12,
      'التغابن': 18, 'المنافقون': 11, 'الجمعة': 11, 'الصف': 14, 'الممتحنة': 13,
      'الحشر': 24, 'المجادلة': 22,
      'البقرة (186-187)': { from: 186, to: 187 },
      'آل عمران (102-105)': { from: 102, to: 105 },
      'آل عمران (139-144)': { from: 139, to: 144 },
      'آل عمران (159-164)': { from: 159, to: 164 },
      'النساء (22-24)': { from: 22, to: 24 },
      'المائدة (90-93)': { from: 90, to: 93 },
      'الأعراف (194-198)': { from: 194, to: 198 },
      'الأنبياء (19-29)': { from: 19, to: 29 },
      'النور (58-59)': { from: 58, to: 59 },
      'الأحزاب (38-48)': { from: 38, to: 48 }
    };

    const summary = {};
    const completedNow = [];

    const completedFilePath = path.join(__dirname, '../data/completedStudents.json');
    let previouslyCompleted = [];
    if (fs.existsSync(completedFilePath)) {
      previouslyCompleted = JSON.parse(fs.readFileSync(completedFilePath, 'utf-8'));
      console.log('📂 Previously completed:', previouslyCompleted);
    }

    for (const s of students) {
      if (!s.className) continue;

      const studentProgress = allProgress.filter(p => p.studentName === s.name);
      const rangesBySurah = {};
      studentProgress.forEach(p => {
        rangesBySurah[p.dropdown1] = rangesBySurah[p.dropdown1] || [];
        rangesBySurah[p.dropdown1].push({ f: +p.dropdown2, t: +p.dropdown3 });
      });

      const surahList = surahsByClass[s.className] || [];
      let allCompleted = surahList.length > 0;

      // Build statuses object for this student
      const statuses = {};

      for (const surah of surahList) {
        const v = versesBySurah[surah];
        if (!v) {
          statuses[surah] = { text: '❌ السورة غير موجودة', color: '#ff0000' };
          allCompleted = false;
          continue;
        }
        const fromVerse = typeof v === 'number' ? 1 : v.from;
        const toVerse = typeof v === 'number' ? v : v.to;

        const doneSet = new Set();
        (rangesBySurah[surah] || []).forEach(r => {
          for (let i = r.f; i <= r.t; i++) doneSet.add(i);
        });

        if (doneSet.size < (toVerse - fromVerse + 1)) {
          allCompleted = false;
        }

        if (doneSet.size === 0) {
          statuses[surah] = { text: 'لم يبدأ بعد', color: '#ff4c4c' };
        } else if (doneSet.size >= (toVerse - fromVerse + 1)) {
          statuses[surah] = { text: `تم الحفظ من الآية ${fromVerse} إلى ${toVerse} (مكتملة)`, color: '#3ebf3e' };
        } else {
          const versesDone = [...doneSet].sort((a, b) => a - b);
          const maxDone = Math.max(...versesDone);
          const next = maxDone + 1;
          statuses[surah] = {
            text: `تم الحفظ من الآية ${fromVerse} إلى ${maxDone} (المتبقي ${next} – ${toVerse})`,
            color: '#f0ad4e'
          };
        }
      }

      if (allCompleted) {
        summary[s.name] = { student: s, statuses };
        if (!previouslyCompleted.includes(s.name)) completedNow.push(s.name);
      }
    }

    console.log('🟢 Newly completed:', completedNow);

    if (completedNow.length > 0) {
      const emailText = `
✨ طلاب أنهوا جميع السور:
${completedNow.map(n => `👤 ${n}`).join('\n')}
📈 المجموع الكلي: ${Object.keys(summary).length} طالب
`;
      try {
        await transporter.sendMail({
          from: 'omsqweb2025@gmail.com',
          to: 'shihabb.alazizii@gmail.com',
          subject: '✨ طلاب أنهوا جميع السور',
          text: emailText
        });
        console.log('✅ Email sent.');
        fs.writeFileSync(completedFilePath, JSON.stringify(Object.keys(summary), null, 2));
      } catch (e) {
        console.error('❌ Email error:', e.message);
      }
    } else {
      console.log('🚫 No new completions.');
    }

    res.render('admin/end-progress-summary', { summary });
  } catch (e) {
    console.error('Route error:', e);
    res.redirect('/admin/dashboard');
  }
});



module.exports = router;
