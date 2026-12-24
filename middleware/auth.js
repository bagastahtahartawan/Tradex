function requireAuth(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ error: 'Belum login' });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.session?.userId || req.session.role !== 'admin')
    return res.status(403).json({ error: 'Akses admin diperlukan' });
  next();
}
module.exports = { requireAuth, requireAdmin };
