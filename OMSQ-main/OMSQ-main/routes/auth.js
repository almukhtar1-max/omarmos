const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Announcement = require('../models/Announcement');

router.get('/login', async (req, res) => {
    const announcements = await Announcement.find().sort({ date: -1 });
    if (req.session.user) {
        switch(req.session.user.role) {
            case 'admin': return res.redirect('/admin/dashboard');
            case 'teacher': return res.redirect('/teacher/dashboard');
            case 'student': return res.redirect('/student/dashboard');
            default: res.render('index');
        }
    }
    res.render('auth/login', {user: req.session.user, students: [], announcements });
});

router.post('/login', async (req, res) => {
    const { userId, password } = req.body;

    try {
        const users = await User.find({ userId });

        if (!users || users.length === 0) {
            return res.status(401).render('auth/login', {
                error: 'المستخدم غير مسجل',
                students: []
            });
        }

        if (password) {
            // Try to log in the first user with password (admin/teacher)
            const user = users[0];

            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).render('auth/login', {
                    error: 'كلمة المرور غير صحيحة',
                    students: []
                });
            }

            req.session.user = user;
            return res.redirect(`/${user.role}/dashboard`);
        } else {
            // No password given: check for students only
            const students = users.filter(u => u.role === 'student');

            if (students.length === 0) {
                return res.status(401).render('auth/login', {
                    error: 'لم يتم العثور على طلاب مرتبطين برقم الهاتف هذا',
                    students: []
                });
            }

            return res.render('auth/login', {
                students,
                error: null
            });
        }
    } catch (err) {
        console.error(err);
        res.status(500).render('auth/login', {
            error: 'حدث خطأ غير متوقع. الرجاء المحاولة لاحقًا',
            students: []
        });
    }
});


router.get('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            console.error('Error destroying session:', err);
        }
        res.redirect('/login');
    });
});

router.post('/student-login', async (req, res) => {
    const { name } = req.body;

    try {
        const user = await User.findOne({ name, role: 'student' });

        if (!user) {
            return res.status(403).render('auth/login', {
                error: 'محاولة دخول غير صالحة',
                students: []
            });
        }

        req.session.user = user;
        return res.redirect('/student/dashboard');

    } catch (err) {
        console.error(err);
        return res.status(500).render('auth/login', {
            error: 'حدث خطأ غير متوقع أثناء تسجيل الدخول',
            students: []
        });
    }
});


module.exports = router;