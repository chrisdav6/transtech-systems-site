module.exports = function redirectWithSession(req, res, destination) {
  return req.session.save((error) => {
    if (error) {
      console.error('Session save before redirect failed:', error);
    }

    return res.redirect(destination);
  });
};
