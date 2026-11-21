'use strict';
const bcrypt = require('bcrypt');


module.exports = {
  async up(queryInterface) {
    return queryInterface.sequelize.transaction(async transaction => {
      const insert = async (table, rows, options) => {
        const relation = { Lessons: ['studentId','LessonStudents','lessonId'], Tutors: ['subjectId','TutorSubjects','tutorId'], Materials: ['lessonId','LessonMaterials','materialId'], Students: ['parentId','StudentParents','studentId'] }[table];
        if (!relation) return queryInterface.bulkInsert(table, rows, options);
        const [field, join, owner] = relation;
        await queryInterface.bulkInsert(table, rows.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== field))), options);
        const links = rows.filter(row => row[field] != null).map(row => ({ [owner]: row.id, [field]: row[field] }));
        if (links.length) await queryInterface.bulkInsert(join, links, options);
      };
      const now = new Date();

      // ── Users ──────────────────────────────────────────────────────────────
      const hash = await bcrypt.hash('password123', 10);

      await insert('Users', [
        { id:  1, email: 'admin@lumio.app',      passwordHash: hash, role: 'admin',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        // tutors
        { id:  2, email: 'a.petrova@lumio.app',  passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  3, email: 'd.volkov@lumio.app',   passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  4, email: 'e.sorokina@lumio.app', passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  5, email: 'i.kovalev@lumio.app',  passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  6, email: 'm.novikova@lumio.app', passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  7, email: 'a.sidorov@lumio.app',  passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  8, email: 'o.krasnova@lumio.app', passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id:  9, email: 'p.medvedev@lumio.app', passwordHash: hash, role: 'tutor',   locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        // students
        { id: 10, email: 'm.kozlov@example.com', passwordHash: hash, role: 'student', locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id: 11, email: 's.belova@example.com', passwordHash: hash, role: 'student', locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id: 12, email: 'a.zhukov@example.com', passwordHash: hash, role: 'student', locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id: 13, email: 'p.morozova@example.com',passwordHash: hash,role: 'student', locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
        { id: 14, email: 'n.popov@example.com',  passwordHash: hash, role: 'student', locale: 'ru', currency: 'BYN', createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Subjects ───────────────────────────────────────────────────────────
      await insert('Subjects', [
        { id: 1, name: 'Математика',    iconName: 'calculator',    description: 'Алгебра, геометрия, анализ', createdAt: now, updatedAt: now },
        { id: 2, name: 'Физика',        iconName: 'atom',          description: 'Механика, термодинамика, оптика', createdAt: now, updatedAt: now },
        { id: 3, name: 'Химия',         iconName: 'flask-conical', description: 'Органическая и неорганическая химия', createdAt: now, updatedAt: now },
        { id: 4, name: 'Биология',      iconName: 'leaf',          description: 'Ботаника, зоология, анатомия', createdAt: now, updatedAt: now },
        { id: 5, name: 'Английский',    iconName: 'languages',     description: 'Разговорный, грамматика, подготовка к экзаменам', createdAt: now, updatedAt: now },
        { id: 6, name: 'Русский язык',  iconName: 'book-open',     description: 'Орфография, пунктуация, сочинения', createdAt: now, updatedAt: now },
        { id: 7, name: 'История',       iconName: 'landmark',      description: 'История Беларуси и мира', createdAt: now, updatedAt: now },
        { id: 8, name: 'Программирование', iconName: 'code-2',     description: 'Python, JavaScript, алгоритмы', createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Tutors ─────────────────────────────────────────────────────────────
      await insert('Tutors', [
        { id: 1, userId:  2, subjectId: 1, name: 'Анна Петрова',    bio: 'Опытный репетитор по математике. Помогаю подготовиться к ЦТ и олимпиадам. 10 лет практики.',                          hourlyRate: 30, city: 'Минск',   experienceYears: 10, rating: 4.9, reviewCount: 42, phone: '+375291234567', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 2, userId:  3, subjectId: 2, name: 'Дмитрий Волков',  bio: 'Физик-теоретик, доцент БГТУ. Объясняю сложное простым языком. Работаю с учениками 8–11 классов.',                     hourlyRate: 35, city: 'Минск',   experienceYears: 8,  rating: 4.8, reviewCount: 28, phone: '+375297654321', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 3, userId:  4, subjectId: 5, name: 'Елена Сорокина',  bio: 'Native-like English speaker. Жила в Лондоне 5 лет. Готовлю к IELTS, FCE, бизнес-английскому.',                       hourlyRate: 40, city: 'Гродно',  experienceYears: 7,  rating: 4.7, reviewCount: 35, phone: '+375291112233', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 4, userId:  5, subjectId: 8, name: 'Игорь Ковалёв',   bio: 'Senior Developer в IT-компании. Обучаю Python и JavaScript с нуля до уровня Junior. Готовлю к собеседованиям.',      hourlyRate: 50, city: 'Минск',   experienceYears: 5,  rating: 4.9, reviewCount: 19, phone: '+375299988776', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 5, userId:  6, subjectId: 3, name: 'Мария Новикова',  bio: 'Кандидат химических наук. Делаю химию понятной и интересной. Помогаю с подготовкой к ЦТ.',                            hourlyRate: 28, city: 'Брест',   experienceYears: 12, rating: 4.6, reviewCount: 31, phone: '+375256667788', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 6, userId:  7, subjectId: 1, name: 'Алексей Сидоров', bio: 'Математик, призёр республиканских олимпиад. Работаю с одарёнными детьми и теми, кому нужна основательная база.',    hourlyRate: 25, city: 'Витебск', experienceYears: 6,  rating: 4.5, reviewCount: 17, phone: '+375212345678', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 7, userId:  8, subjectId: 4, name: 'Ольга Краснова',  bio: 'Преподаватель биологии с 15-летним стажем. Специализируюсь на подготовке к ЦТ и вступительным экзаменам в медвузы.', hourlyRate: 27, city: 'Минск',   experienceYears: 15, rating: 4.8, reviewCount: 48, phone: '+375291357924', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
        { id: 8, userId:  9, subjectId: 7, name: 'Павел Медведев',  bio: 'Историк, аспирант БГУ. Интересные занятия по истории Беларуси и мировой истории. Нестандартный подход.',              hourlyRate: 22, city: 'Могилёв', experienceYears: 4,  rating: 4.4, reviewCount: 12, phone: '+375222468135', isActive: true, photoUrl: null, createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Students ───────────────────────────────────────────────────────────
      await insert('Students', [
        { id: 1, userId: 10, name: 'Максим Козлов',   grade: 11, phone: '+375291000001', goal: 'Поступить в БГУИР на факультет ИКТ', createdAt: now, updatedAt: now },
        { id: 2, userId: 11, name: 'София Белова',    grade: 10, phone: '+375292000002', goal: 'Улучшить оценку по математике',      createdAt: now, updatedAt: now },
        { id: 3, userId: 12, name: 'Артём Жуков',     grade: null, phone: '+375293000003', goal: 'Научиться программировать на Python', createdAt: now, updatedAt: now },
        { id: 4, userId: 13, name: 'Полина Морозова', grade:  9, phone: '+375294000004', goal: 'Сдать ЦТ по английскому на 80+',    createdAt: now, updatedAt: now },
        { id: 5, userId: 14, name: 'Никита Попов',    grade: 11, phone: '+375295000005', goal: 'Олимпиада по физике',                createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Lessons ────────────────────────────────────────────────────────────
      const d = (daysOffset, h = 14) => {
        const dt = new Date(now);
        dt.setDate(dt.getDate() + daysOffset);
        dt.setHours(h, 0, 0, 0);
        return dt;
      };

      await insert('Lessons', [
        // past — done
        { id:  1, tutorId: 1, studentId: 1, subjectId: 1, topic: 'Производные и правила дифференцирования',  scheduledAt: d(-14), durationMinutes: 60, status: 'done',      meetingLink: 'https://meet.lumio.app/room/1',  notes: null, createdAt: now, updatedAt: now },
        { id:  2, tutorId: 1, studentId: 2, subjectId: 1, topic: 'Решение систем линейных уравнений',         scheduledAt: d(-10), durationMinutes: 60, status: 'done',      meetingLink: 'https://meet.lumio.app/room/2',  notes: null, createdAt: now, updatedAt: now },
        { id:  3, tutorId: 4, studentId: 3, subjectId: 8, topic: 'Введение в Python: типы данных и функции', scheduledAt: d(-7),  durationMinutes: 90, status: 'done',      meetingLink: 'https://meet.lumio.app/room/3',  notes: 'Прошли списки, словари, функции', createdAt: now, updatedAt: now },
        { id:  4, tutorId: 3, studentId: 4, subjectId: 5, topic: 'Present Perfect vs Past Simple',           scheduledAt: d(-5),  durationMinutes: 60, status: 'done',      meetingLink: 'https://meet.lumio.app/room/4',  notes: null, createdAt: now, updatedAt: now },
        { id:  5, tutorId: 2, studentId: 5, subjectId: 2, topic: 'Законы Ньютона и их применение',           scheduledAt: d(-3),  durationMinutes: 60, status: 'done',      meetingLink: 'https://meet.lumio.app/room/5',  notes: null, createdAt: now, updatedAt: now },
        { id:  6, tutorId: 1, studentId: 1, subjectId: 1, topic: 'Интегралы: неопределённый и определённый', scheduledAt: d(-1),  durationMinutes: 60, status: 'cancelled', meetingLink: null,                              notes: 'Отменено по болезни ученика', createdAt: now, updatedAt: now },
        // upcoming — planned
        { id:  7, tutorId: 1, studentId: 1, subjectId: 1, topic: 'Интегралы: методы интегрирования',         scheduledAt: d(1,  10), durationMinutes: 60, status: 'planned', meetingLink: 'https://meet.lumio.app/room/7',  notes: null, createdAt: now, updatedAt: now },
        { id:  8, tutorId: 4, studentId: 3, subjectId: 8, topic: 'ООП в Python: классы и наследование',      scheduledAt: d(2,  15), durationMinutes: 90, status: 'planned', meetingLink: 'https://meet.lumio.app/room/8',  notes: null, createdAt: now, updatedAt: now },
        { id:  9, tutorId: 3, studentId: 4, subjectId: 5, topic: 'Conditionals: First and Second',           scheduledAt: d(3,  11), durationMinutes: 60, status: 'planned', meetingLink: 'https://meet.lumio.app/room/9',  notes: null, createdAt: now, updatedAt: now },
        { id: 10, tutorId: 2, studentId: 5, subjectId: 2, topic: 'Работа и энергия. Закон сохранения',       scheduledAt: d(4,  16), durationMinutes: 60, status: 'planned', meetingLink: 'https://meet.lumio.app/room/10', notes: null, createdAt: now, updatedAt: now },
        { id: 11, tutorId: 7, studentId: 2, subjectId: 4, topic: 'Строение клетки: органоиды и функции',     scheduledAt: d(5,  14), durationMinutes: 60, status: 'planned', meetingLink: 'https://meet.lumio.app/room/11', notes: null, createdAt: now, updatedAt: now },
        { id: 12, tutorId: 1, studentId: 2, subjectId: 1, topic: 'Прогрессии: арифметическая и геометрическая', scheduledAt: d(7, 10), durationMinutes: 60, status: 'planned', meetingLink: 'https://meet.lumio.app/room/12', notes: null, createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Bookings ───────────────────────────────────────────────────────────
      await insert('Bookings', [
        { id: 1, tutorId: 5, studentId: 1, subjectId: 3, requestedAt: d(-2), status: 'pending',  message: 'Хочу подготовиться к ЦТ по химии. Начальный уровень.',   createdAt: now, updatedAt: now },
        { id: 2, tutorId: 6, studentId: 2, subjectId: 1, requestedAt: d(-3), status: 'accepted', message: 'Нужна помощь с геометрией, совсем не понимаю.',           createdAt: now, updatedAt: now },
        { id: 3, tutorId: 8, studentId: 4, subjectId: 7, requestedAt: d(-1), status: 'pending',  message: 'Готовлюсь к экзамену по истории Беларуси.',               createdAt: now, updatedAt: now },
        { id: 4, tutorId: 3, studentId: 5, subjectId: 5, requestedAt: d(-4), status: 'rejected', message: 'Нужен разговорный английский для поездки.',               createdAt: now, updatedAt: now },
        { id: 5, tutorId: 4, studentId: 1, subjectId: 8, requestedAt: now,   status: 'pending',  message: 'Хочу освоить JavaScript и веб-разработку.',               createdAt: now, updatedAt: now },
      ], { transaction });

      // ── Materials ──────────────────────────────────────────────────────────
      await insert('Materials', [
        { id: 1, tutorId: 1, subjectId: 1, lessonId: 1, title: 'Правила дифференцирования — шпаргалка',   description: 'Все основные формулы на одном листе', type: 'file', fileUrl: '/uploads/demo/diff-rules.pdf',    fileName: 'diff-rules.pdf',    mimeType: 'application/pdf', fileSize: 102400, createdAt: now, updatedAt: now },
        { id: 2, tutorId: 1, subjectId: 1, lessonId: 1, title: 'Задачи на производные — домашнее задание', description: null,                                   type: 'file', fileUrl: '/uploads/demo/hw-derivatives.pdf', fileName: 'hw-derivatives.pdf', mimeType: 'application/pdf', fileSize: 86400,  createdAt: now, updatedAt: now },
        { id: 3, tutorId: 4, subjectId: 8, lessonId: 3, title: 'Python: конспект занятия №1',              description: 'Типы данных, функции, циклы',         type: 'file', fileUrl: '/uploads/demo/python-notes-1.pdf', fileName: 'python-notes-1.pdf', mimeType: 'application/pdf', fileSize: 204800, createdAt: now, updatedAt: now },
        { id: 4, tutorId: 3, subjectId: 5, lessonId: null, title: 'IELTS Writing — структура эссе',        description: 'Шаблоны и клише для Writing Task 2',  type: 'file', fileUrl: '/uploads/demo/ielts-writing.pdf',  fileName: 'ielts-writing.pdf',  mimeType: 'application/pdf', fileSize: 153600, createdAt: now, updatedAt: now },
        { id: 5, tutorId: 2, subjectId: 2, lessonId: 5, title: 'Законы Ньютона — презентация',             description: null,                                   type: 'file', fileUrl: '/uploads/demo/newton-laws.pdf',    fileName: 'newton-laws.pdf',    mimeType: 'application/pdf', fileSize: 512000, createdAt: now, updatedAt: now },
      ], { transaction });
      // Explicit seed IDs must not collide with subsequent API inserts.
      for (const table of ['Users', 'Subjects', 'Tutors', 'Students', 'Lessons', 'Bookings', 'Materials']) {
        await queryInterface.sequelize.query(`SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), (SELECT MAX(id) FROM "${table}"))`, { transaction });
      }

    });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('Materials', null, {});
    await queryInterface.bulkDelete('Bookings',  null, {});
    await queryInterface.bulkDelete('Lessons',   null, {});
    await queryInterface.bulkDelete('Students',  null, {});
    await queryInterface.bulkDelete('Tutors',    null, {});
    await queryInterface.bulkDelete('Subjects',  null, {});
    await queryInterface.bulkDelete('Users',     null, {});
  },
};
