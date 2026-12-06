'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Lessons', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      tutorId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Tutors', key: 'id' },
        onDelete: 'CASCADE',
      },
      studentId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Students', key: 'id' },
        onDelete: 'CASCADE',
      },
      subjectId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'Subjects', key: 'id' },
        onDelete: 'SET NULL',
      },
      topic: { type: Sequelize.STRING, allowNull: false },
      scheduledAt: { type: Sequelize.DATE, allowNull: false },
      durationMinutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 60,
      },
      status: {
        type: Sequelize.ENUM('planned', 'done', 'cancelled'),
        allowNull: false,
        defaultValue: 'planned',
      },
      meetingLink: { type: Sequelize.STRING, allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Lessons');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Lessons_status";');
  },
};
