// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// "Today" means today in India, whatever time zone the server runs in.
const IST = 5.5 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;
const startOfToday = () => new Date(Math.floor((Date.now() + IST) / DAY) * DAY - IST);
const startOfTomorrow = () => new Date(startOfToday().getTime() + DAY);
module.exports = { startOfToday, startOfTomorrow };
