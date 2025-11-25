const getUserProfile = async (req, res) => {
  res.json({ user: req.user });
};

module.exports = getUserProfile;
