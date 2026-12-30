const fs = require("fs");
const file = "./public/js/app.js";

let content = fs.readFileSync(file, "utf8");

const old = "courses:[['title','Course title'],['category','Category'],['duration','Duration'],['progress','Progress %','number'],['mandatory','Mandatory','checkbox']],";

const addition = "documents:[['title','Document title'],['type','Document type','select',['Manual','Procedure','Guideline','Circular','Emergency Plan']],['version','Version'],['updated_at','Updated date','date'],['category','Category']],";

if (content.includes("documents:[['title','Document title']")) {
  console.log("Documents form already exists.");
} else if (content.includes(old)) {
  content = content.replace(old, old + addition);
  fs.writeFileSync(file, content, "utf8");
  console.log("Documents form fixed successfully.");
} else {
  console.error("Expected code not found. Backup restored, no further changes made.");
  process.exit(1);
}
