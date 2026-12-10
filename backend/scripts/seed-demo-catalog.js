'use strict';

require('dotenv').config();

const bcrypt = require('bcrypt');
const mongo = require('../config/mongo');
const { Review } = require('../mongo');
const { Lesson, Student, Subject, Tutor, User, sequelize } = require('../models');
const { mutate } = require('../services/reviews');
const {
  subjects,
  tutors,
  families,
  adultStudents,
  goals,
  reviewFormats,
} = require('./fixtures/demo-catalog');

const DAY = 24 * 60 * 60 * 1000;
const DEMO_PASSWORD = 'password123';

function demoEmail(role, index) {
  return `${role}.${String(index + 1).padStart(2, '0')}@lumio.example.test`;
}

async function seedPostgres(passwordHash) {
  return sequelize.transaction(async (transaction) => {
    await sequelize.query('SELECT pg_advisory_xact_lock(1279872335, 1)', { transaction });

    async function account(role, index, name) {
      const email = demoEmail(role, index);
      const [user] = await User.findOrCreate({
        where: { email },
        defaults: { name, role, passwordHash },
        transaction,
      });
      if (user.role !== role) throw new Error(`Demo address has an unexpected role: ${email}`);

      return user;
    }

    const subjectByKey = new Map();
    for (const [key, [name, iconName]] of Object.entries(subjects)) {
      const [subject] = await Subject.findOrCreate({
        where: { name },
        defaults: { iconName },
        transaction,
      });
      subjectByKey.set(key, subject);
    }

    const students = [];
    async function addStudent(name, grade) {
      const index = students.length;
      const user = await account('student', index, name);
      const [student] = await Student.findOrCreate({
        where: { userId: user.id },
        defaults: { name, grade, goal: goals[index % goals.length] },
        transaction,
      });

      students.push(student);
      return student;
    }

    for (const [index, [name, firstChild, secondChild]] of families.entries()) {
      const parent = await account('parent', index, name);
      const first = await addStudent(firstChild, 8 + (index % 4));
      const second = await addStudent(secondChild, 5 + (index % 3));
      await parent.addChildren([first, second], { transaction });
    }

    for (const name of adultStudents) await addStudent(name, null);

    const now = Date.now();
    const groups = [];

    for (const [index, [name, city, key, hourlyRate, experienceYears, bio]] of tutors.entries()) {
      const user = await account('tutor', index, name);
      const [tutor] = await Tutor.findOrCreate({
        where: { userId: user.id },
        defaults: { name, city, hourlyRate, experienceYears, bio },
        transaction,
      });
      const subject = subjectByKey.get(key);
      await tutor.addSubject(subject, { transaction });

      const [, , topics, observations] = subjects[key];
      const topic = topics[index % topics.length];
      const size = 5 + (index % 6);
      const participants = Array.from(
        { length: size },
        (_unused, offset) => students[(index * 7 + offset) % students.length]
      );
      const [completed] = await Lesson.findOrCreate({
        where: { tutorId: tutor.id, subjectId: subject.id, topic },
        defaults: { status: 'done', scheduledAt: new Date(now - (20 + index) * DAY) },
        transaction,
      });
      if (completed.status !== 'done')
        throw new Error(`Demo review group has no completed lesson for ${name}`);

      await completed.addStudents(participants, { transaction });

      const [upcoming] = await Lesson.findOrCreate({
        where: { tutorId: tutor.id, subjectId: subject.id, topic: `${topic}. Практикум` },
        defaults: { status: 'planned', scheduledAt: new Date(now + (1 + (index % 10)) * DAY) },
        transaction,
      });
      await upcoming.addStudents(participants.slice(0, 3), { transaction });
      groups.push({ tutor, participants, completed, observations });
    }

    return groups;
  });
}

async function seedReviews(groups) {
  let inserted = 0;
  let total = 0;
  const ratings = [5, 5, 4, 5, 5, 4, 5, 3, 5, 4];

  for (const [index, { tutor, participants, completed, observations }] of groups.entries()) {
    const operations = participants.map((student, position) => {
      const rating = ratings[(index * 3 + position) % ratings.length];
      const endings = reviewFormats[rating];
      const comment = `${observations[position % observations.length]} ${endings[(index + position) % endings.length]}`;
      const createdAt = new Date(+completed.scheduledAt + (position + 1) * DAY);

      return {
        updateOne: {
          filter: { tutorId: tutor.id, studentId: student.id },
          update: {
            $setOnInsert: {
              authorId: student.userId,
              authorName: student.name,
              rating,
              comment,
              createdAt,
              updatedAt: createdAt,
            },
          },
          upsert: true,
        },
      };
    });
    const result = await mutate(tutor.id, () =>
      Review.bulkWrite(operations, { timestamps: false })
    );
    inserted += result.upsertedCount;
    total += participants.length;
  }

  return { inserted, total };
}

async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Demo accounts are for development and test databases');

  try {
    await sequelize.authenticate();
    await mongo.connect();
    const groups = await seedPostgres(await bcrypt.hash(DEMO_PASSWORD, 10));
    const { inserted, total } = await seedReviews(groups);

    console.log(
      `Demo catalog: ${groups.length} tutors, ${families.length * 2 + adultStudents.length} students, ${families.length} parents, ${total} reviews (${inserted} inserted)`
    );
  } finally {
    await Promise.allSettled([sequelize.close(), mongo.close()]);
  }
}

main().catch((error) => {
  console.error(`Demo catalog import failed: ${error.message}`);
  process.exitCode = 1;
});
