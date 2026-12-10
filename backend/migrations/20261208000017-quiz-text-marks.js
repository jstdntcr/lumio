'use strict';

module.exports = {
  up(q, S) {
    return q.addColumn('QuizAttempts', 'textMarks', { type: S.JSONB, allowNull: true });
  },

  down(q) {
    return q.removeColumn('QuizAttempts', 'textMarks');
  },
};
