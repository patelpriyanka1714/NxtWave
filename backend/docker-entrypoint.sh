#!/bin/sh
set -e

echo "Seeding database..."
node -e "
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const MONGODB_URL = process.env.DATABASE_URL;

const orgSchema = new mongoose.Schema({ name: String, slug: { type: String, unique: true } }, { timestamps: true });
const userSchema = new mongoose.Schema({
  email: { type: String, unique: true, lowercase: true },
  passwordHash: String,
  name: String,
  role: { type: String, enum: ['ADMIN','MANAGER','MEMBER'], default: 'MEMBER' },
  organizationId: mongoose.Schema.Types.ObjectId,
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
const projectSchema = new mongoose.Schema({
  name: String,
  description: String,
  organizationId: mongoose.Schema.Types.ObjectId,
}, { timestamps: true });

const Organization = mongoose.model('Organization', orgSchema);
const User = mongoose.model('User', userSchema);
const Project = mongoose.model('Project', projectSchema);

async function seed() {
  await mongoose.connect(MONGODB_URL);

  const existingOrg = await Organization.findOne({ slug: 'acme-corp' });
  if (existingOrg) {
    console.log('DB already seeded, skipping.');
    await mongoose.disconnect();
    return;
  }

  const org = await Organization.create({ name: 'Acme Corp', slug: 'acme-corp' });

  const [a, m, me] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Manager@123', 10),
    bcrypt.hash('Member@123', 10),
  ]);

  await User.create([
    { email: 'admin@acme.com', name: 'Alice Admin', passwordHash: a, role: 'ADMIN', organizationId: org._id },
    { email: 'manager@acme.com', name: 'Bob Manager', passwordHash: m, role: 'MANAGER', organizationId: org._id },
    { email: 'member@acme.com', name: 'Carol Member', passwordHash: me, role: 'MEMBER', organizationId: org._id },
  ]);

  await Project.create({ name: 'Alpha Launch', description: 'First product launch', organizationId: org._id });

  console.log('Seed complete.');
  console.log('Credentials: admin@acme.com/Admin@123  manager@acme.com/Manager@123  member@acme.com/Member@123');
  await mongoose.disconnect();
}

seed().catch(e => { console.error(e); process.exit(1); });
"

echo "Starting server..."
exec node dist/app.js
