const nodemailer = require('nodemailer');

async function sendTestEmail() {
  let transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'omsqweb2025@gmail.com',
        pass: 'psld yzew tlpi nqpx' // Use an App Password if using Gmail
    },
  });

  let info = await transporter.sendMail({
    from: '"Test" <omsqweb2025@gmail.com>',
    to: 'shihabb.alazizii@gmail.com',
    subject: 'Test Email from Node',
    text: 'Hello! This is a test email.',
  });

  console.log('Email sent:', info.messageId);
}

sendTestEmail().catch(console.error);
