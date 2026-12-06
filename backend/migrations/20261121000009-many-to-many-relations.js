'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      await q.createTable(
        'LessonStudents',
        {
          lessonId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Lessons', key: 'id' },
            onDelete: 'CASCADE',
          },
          studentId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Students', key: 'id' },
            onDelete: 'CASCADE',
          },
        },
        { transaction }
      );
      await q.sequelize.query(
        'INSERT INTO "LessonStudents" ("lessonId", "studentId") SELECT "id", "studentId" FROM "Lessons" WHERE "studentId" IS NOT NULL',
        { transaction }
      );
      await q.removeColumn('Lessons', 'studentId', { transaction });
      await q.createTable(
        'TutorSubjects',
        {
          tutorId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Tutors', key: 'id' },
            onDelete: 'CASCADE',
          },
          subjectId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Subjects', key: 'id' },
            onDelete: 'CASCADE',
          },
        },
        { transaction }
      );
      await q.sequelize.query(
        'INSERT INTO "TutorSubjects" ("tutorId", "subjectId") SELECT "id", "subjectId" FROM "Tutors" WHERE "subjectId" IS NOT NULL',
        { transaction }
      );
      await q.removeColumn('Tutors', 'subjectId', { transaction });
      await q.createTable(
        'LessonMaterials',
        {
          materialId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Materials', key: 'id' },
            onDelete: 'CASCADE',
          },
          lessonId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Lessons', key: 'id' },
            onDelete: 'CASCADE',
          },
        },
        { transaction }
      );
      await q.sequelize.query(
        'INSERT INTO "LessonMaterials" ("materialId", "lessonId") SELECT "id", "lessonId" FROM "Materials" WHERE "lessonId" IS NOT NULL',
        { transaction }
      );
      await q.removeColumn('Materials', 'lessonId', { transaction });
      await q.createTable(
        'StudentParents',
        {
          studentId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Students', key: 'id' },
            onDelete: 'CASCADE',
          },
          parentId: {
            type: S.INTEGER,
            primaryKey: true,
            references: { model: 'Users', key: 'id' },
            onDelete: 'CASCADE',
          },
        },
        { transaction }
      );
      await q.sequelize.query(
        'INSERT INTO "StudentParents" ("studentId", "parentId") SELECT "id", "parentId" FROM "Students" WHERE "parentId" IS NOT NULL',
        { transaction }
      );
      await q.removeColumn('Students', 'parentId', { transaction });
      await q.removeConstraint('Bookings', 'Bookings_lessonId_key', {
        transaction,
      });
    });
  },
  async down(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const [duplicatesLesson] = await q.sequelize.query(
        'SELECT 1 FROM "LessonStudents" GROUP BY "lessonId" HAVING COUNT(*) > 1 LIMIT 1',
        { transaction }
      );

      if (duplicatesLesson.length)
        throw new Error('Cannot roll back multiple students; migrate data explicitly first');

      await q.addColumn(
        'Lessons',
        'studentId',
        {
          type: S.INTEGER,
          allowNull: true,
          references: { model: 'Students', key: 'id' },
          onDelete: 'CASCADE',
        },
        { transaction }
      );
      await q.sequelize.query(
        'UPDATE "Lessons" o SET "studentId" = j."studentId" FROM "LessonStudents" j WHERE o.id = j."lessonId"',
        { transaction }
      );
      await q.dropTable('LessonStudents', { transaction });

      const [duplicatesTutor] = await q.sequelize.query(
        'SELECT 1 FROM "TutorSubjects" GROUP BY "tutorId" HAVING COUNT(*) > 1 LIMIT 1',
        { transaction }
      );

      if (duplicatesTutor.length)
        throw new Error('Cannot roll back multiple subjects; migrate data explicitly first');

      await q.addColumn(
        'Tutors',
        'subjectId',
        {
          type: S.INTEGER,
          allowNull: true,
          references: { model: 'Subjects', key: 'id' },
          onDelete: 'SET NULL',
        },
        { transaction }
      );
      await q.sequelize.query(
        'UPDATE "Tutors" o SET "subjectId" = j."subjectId" FROM "TutorSubjects" j WHERE o.id = j."tutorId"',
        { transaction }
      );
      await q.dropTable('TutorSubjects', { transaction });

      const [duplicatesMaterial] = await q.sequelize.query(
        'SELECT 1 FROM "LessonMaterials" GROUP BY "materialId" HAVING COUNT(*) > 1 LIMIT 1',
        { transaction }
      );

      if (duplicatesMaterial.length)
        throw new Error('Cannot roll back multiple lessons; migrate data explicitly first');

      await q.addColumn(
        'Materials',
        'lessonId',
        {
          type: S.INTEGER,
          allowNull: true,
          references: { model: 'Lessons', key: 'id' },
          onDelete: 'SET NULL',
        },
        { transaction }
      );
      await q.sequelize.query(
        'UPDATE "Materials" o SET "lessonId" = j."lessonId" FROM "LessonMaterials" j WHERE o.id = j."materialId"',
        { transaction }
      );
      await q.dropTable('LessonMaterials', { transaction });

      const [duplicatesStudent] = await q.sequelize.query(
        'SELECT 1 FROM "StudentParents" GROUP BY "studentId" HAVING COUNT(*) > 1 LIMIT 1',
        { transaction }
      );

      if (duplicatesStudent.length)
        throw new Error('Cannot roll back multiple parents; migrate data explicitly first');

      await q.addColumn(
        'Students',
        'parentId',
        {
          type: S.INTEGER,
          allowNull: true,
          references: { model: 'Users', key: 'id' },
          onDelete: 'SET NULL',
        },
        { transaction }
      );
      await q.sequelize.query(
        'UPDATE "Students" o SET "parentId" = j."parentId" FROM "StudentParents" j WHERE o.id = j."studentId"',
        { transaction }
      );
      await q.dropTable('StudentParents', { transaction });
      await q.addConstraint('Bookings', {
        fields: ['lessonId'],
        type: 'unique',
        name: 'Bookings_lessonId_key',
        transaction,
      });
    });
  },
};
