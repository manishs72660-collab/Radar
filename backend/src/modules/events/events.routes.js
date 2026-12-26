const express = require('express');
const { protect } = require('../auth/auth.middleware');
const { addClient } = require('./events.hub');

const HEARTBEAT_MS = 25000; // proxy khali connection band na kare
const MAX_LIFE_MS = 15 * 60 * 1000; // phir client dobara connect kare, token dobara check ho

const router = express.Router();

router.get('/stream', protect, (req, res) => {
  const remove = addClient(req.user.id, res);
  if (!remove) return res.status(429).json({ message: 'Too many live connections' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');

  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  const expiry = setTimeout(() => res.end(), MAX_LIFE_MS);

  res.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    remove();
  });
});

module.exports = router;