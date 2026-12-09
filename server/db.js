const db = require("knex")(require("./config").db);
module.exports = db;
