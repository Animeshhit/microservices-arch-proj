const router = require("express").Router();
const loginUser = require("../contorllers/login.controllers");

router.post("/", loginUser);

module.exports = router;
