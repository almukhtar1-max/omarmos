const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const User = require('./models/User');
const Progress = require('./models/Progress');
require('dotenv').config(); 

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'omsqweb2025@gmail.com',
    pass: 'psld yzew tlpi nqpx',
  },
});

const completedFilePath = path.join(__dirname, './data/completedStudents.json');

if (!fs.existsSync(path.dirname(completedFilePath))) {
  fs.mkdirSync(path.dirname(completedFilePath), { recursive: true });
}
if (!fs.existsSync(completedFilePath)) {
  fs.writeFileSync(completedFilePath, '[]');
}

let isRunning = false;

async function runAutoCheck() {
  if (isRunning) return;
  isRunning = true;

  try {
    const students = await User.find({ role: 'student' }).lean();
    const allProgress = await Progress.find({}).lean();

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

    const previouslyCompleted = JSON.parse(fs.readFileSync(completedFilePath, 'utf-8'));
    const completedNow = [];

    for (const student of students) {
      if (!student.className) continue;

      const classSurahs = surahsByClass[student.className] || [];
      if (classSurahs.length === 0) continue;

      const studentProgress = allProgress.filter(p => p.studentName === student.name);
      const rangesBySurah = {};
      studentProgress.forEach(p => {
        rangesBySurah[p.dropdown1] = rangesBySurah[p.dropdown1] || [];
        rangesBySurah[p.dropdown1].push({ f: +p.dropdown2, t: +p.dropdown3 });
      });

      let fullyCompleted = true;

      for (const surah of classSurahs) {
        const verses = versesBySurah[surah];
        if (!verses) {
          fullyCompleted = false;
          break;
        }

        const from = typeof verses === 'number' ? 1 : verses.from;
        const to = typeof verses === 'number' ? verses : verses.to;

        const done = new Set();
        (rangesBySurah[surah] || []).forEach(r => {
          for (let i = r.f; i <= r.t; i++) done.add(i);
        });

        if (done.size < (to - from + 1)) {
          fullyCompleted = false;
          break;
        }
      }

      if (fullyCompleted && !previouslyCompleted.includes(student.name)) {
        completedNow.push(student.name);
      }
    }

    if (completedNow.length > 0) {
      const allCompleted = [...new Set([...previouslyCompleted, ...completedNow])];
      fs.writeFileSync(completedFilePath, JSON.stringify(allCompleted, null, 2));

      const emailBody = `
✨ طلاب أنهوا جميع السور مؤخرا:
${completedNow.map(name => `👤 ${name}`).join('\n')}

✨ طلاب أنهوا جميع السور سابقا:
${previouslyCompleted.map(name => `👤 ${name}`).join('\n')}

📈 المجموع الكلي: ${allCompleted.length} طالب
      `.trim();

      await transporter.sendMail({
        from: 'omsqweb2025@gmail.com',
        to: 'shihabb.alazizii@gmail.com',
        subject: '✨ طلاب أنهوا جميع السور',
        text: emailBody
      });

      console.log('✅ Email sent for:', completedNow);
    }

  } catch (err) {
    console.error('❌ Error in auto-check:', err.message);
  } finally {
    isRunning = false;
  }
}

function startAutoCheck() {
  console.log('📡 Auto-check started every 1 second...');
  setInterval(runAutoCheck, 1000);
}

module.exports = startAutoCheck;
