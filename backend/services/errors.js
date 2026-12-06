'use strict';

const httpError = (message, status = 400) => Object.assign(new Error(message), { status });
const authError = (message, status = 401) => httpError(message, status);

module.exports = { httpError, authError };
