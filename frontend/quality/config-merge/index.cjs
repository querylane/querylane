"use strict";

const { merge, mergeAll } = require("./merge.mjs");

module.exports = Object.assign(merge, { all: mergeAll });
