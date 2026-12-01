const { healthJson } = require("../../lib/core");

exports.handler = async () => ({
  statusCode: 200,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(healthJson()),
});
