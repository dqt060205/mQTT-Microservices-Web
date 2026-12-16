const env = require('../config/env');
const { request } = require('../lib/http');

async function getProfile(token) {
  const response = await request(env.userServiceUrl, '/api/users/me', { token });
  return response?.data;
}

module.exports = { getProfile };
