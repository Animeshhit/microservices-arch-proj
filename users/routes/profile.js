const router = require("express").Router();
const getUserProfile = require("../contorllers/profile.controllers");

router.get("/", getUserProfile);

module.exports = router;
