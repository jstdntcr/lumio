'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const passwordHash = await bcrypt.hash('password123', 10);

    await queryInterface.sequelize.transaction(async (transaction) => {
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id, role, "passwordHash" FROM "Users" WHERE lower(email) = :email',
        { replacements: { email: 'parent@lumio.app' }, transaction }
      );
      let parentId = existing[0]?.id;

      if (parentId) {
        if (
          existing[0].role !== 'parent' ||
          !existing[0].passwordHash ||
          !(await bcrypt.compare('password123', existing[0].passwordHash))
        ) {
          throw new Error('parent@lumio.app is already used by a different account');
        }
      } else {
        const [rows] = await queryInterface.sequelize.query(
          'INSERT INTO "Users" (email, name, "passwordHash", role, locale, currency, "createdAt", "updatedAt") VALUES (:email, :name, :hash, :role, :locale, :currency, NOW(), NOW()) RETURNING id',
          {
            replacements: {
              email: 'parent@lumio.app',
              name: 'Ольга Козлова',
              hash: passwordHash,
              role: 'parent',
              locale: 'ru',
              currency: 'BYN',
            },
            transaction,
          }
        );

        parentId = rows[0].id;
      }

      const [students] = await queryInterface.sequelize.query(
        'SELECT s.id FROM "Students" s JOIN "Users" u ON u.id = s."userId" WHERE u.email IN (:emails)',
        {
          replacements: {
            emails: ['m.kozlov@example.com', 's.belova@example.com'],
          },
          transaction,
        }
      );

      if (students.length !== 2) throw new Error('Run the demo-data seeder before demo-parent');

      for (const student of students) {
        await queryInterface.sequelize.query(
          'INSERT INTO "StudentParents" ("studentId", "parentId") VALUES (:studentId, :parentId) ON CONFLICT DO NOTHING',
          { replacements: { studentId: student.id, parentId }, transaction }
        );
      }
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'DELETE FROM "Users" WHERE email = :email AND role = :role',
      {
        replacements: { email: 'parent@lumio.app', role: 'parent' },
      }
    );
  },
};
