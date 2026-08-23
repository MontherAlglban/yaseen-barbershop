const bcrypt = require("bcryptjs");
const password = process.argv[2];

if (!password) {
  console.error('Usage: npm run hash-admin -- "YourStrongPassword"');
  process.exit(1);
}

bcrypt.hash(password, 12).then(hash => {
  console.log(hash);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
