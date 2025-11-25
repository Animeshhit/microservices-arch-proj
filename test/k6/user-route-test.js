const http = require("k6/http");
const { sleep, check } = require("k6");

export let options = {
  vus: 50, // concurrent users
  duration: "30s", // test duration
};

export default function () {
  // ---- 1. Generate unique email per virtual user ----
  const email = `user_${__VU}_${__ITER}@test.com`;
  const password = "123456";

  // ---- 2. Register ----
  const registerRes = http.post(
    "http://localhost:3000/users/register",
    JSON.stringify({ email, password }),
    { headers: { "Content-Type": "application/json" } },
  );

  check(registerRes, {
    "register status 200/201": (r) => r.status === 200 || r.status === 201,
  });

  // ---- 3. Login ----
  const loginRes = http.post(
    "http://localhost:3000/users/login",
    JSON.stringify({ email, password }),
    { headers: { "Content-Type": "application/json" } },
  );

  check(loginRes, {
    "login status 200": (r) => r.status === 200,
  });

  // Extract token
  const token = loginRes.json("token");

  // ---- 4. Profile ----
  const profileRes = http.get(
    `http://localhost:3000/users/profile?id=${encodeURIComponent(email)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  check(profileRes, {
    "profile status 200": (r) => r.status === 200,
  });

  sleep(1); // keep load realistic
}
