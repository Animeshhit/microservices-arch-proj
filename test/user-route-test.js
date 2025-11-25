const autocannon = require("autocannon");

const instance = autocannon({
  url: "http://localhost:3000",
  connections: 500,
  duration: 30,
  pipelining: 1,
  requests: [
    {
      method: "POST",
      path: "/users/login",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@test.com", password: "123456" }),
    },
    {
      method: "POST",
      path: "/users/register",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "new@test.com",
        password: "123456",
        cPassword: "123456",
      }),
    },
    {
      method: "GET",
      path: "/users/profile",
    },
  ],
});

// Print live progress
autocannon.track(instance, { renderProgressBar: true });

instance.on("done", (result) => {
  console.log("\n=== Load Test Summary ===");

  console.log("Total Requests Sent:", result.requests.total);
  console.log("Completed Requests:", result.requests.completed);
  console.log("Failed Requests:", result.errors);

  console.log("\nLatency (ms):");
  console.log(result.latency);

  console.log("\nHTTP Status Breakdown:");
  console.log(result.statusCodes);

  console.log("\nThroughput (bytes/sec):");
  console.log(result.throughput);

  console.log("\nErrors:");
  console.log(result.errors);

  console.log("\nTest completed");
});
