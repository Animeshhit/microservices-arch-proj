const express = require("express");
const app = express();

const PORT = process.env.PORT || 3001;

app.get("/", (re, res) => {
  res.json({ data: "Hello from comments microservice" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
