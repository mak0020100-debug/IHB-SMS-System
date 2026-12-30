const fs = require("fs");
const file = "./public/js/app.js";
let s = fs.readFileSync(file, "utf8");

s = s.replace(
  '<form id="recordForm"',
  '<form id="recordEntryForm"'
);

s = s.replace(
  "$('#recordForm').onsubmit",
  "$('#recordEntryForm').onsubmit"
);

fs.writeFileSync(file, s, "utf8");
console.log("Document form submit handler fixed.");
