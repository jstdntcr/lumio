'use strict';

module.exports = {
  async up(q, S) {
    await q.addColumn('Bookings', 'lessonId', {
      type: S.INTEGER,
      allowNull: true,
      unique: true,
      references: { model: 'Lessons', key: 'id' },
      onDelete: 'SET NULL',
    });
  },
  async down(q) {
    await q.removeColumn('Bookings', 'lessonId');
  },
};
