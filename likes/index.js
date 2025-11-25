const express = require("express");
const app = express();

const PORT = process.env.PORT || 3003;

app.get("/", (re, res) => {
  res.json({ data: "Hello from likes microservice" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
