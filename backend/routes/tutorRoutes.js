const router = require('express').Router();
const c = require('../controllers/tutorController');

router.get('/', c.getAll);

router.get('/:id/interaction', require('../middleware/auth').authenticate, c.interaction);

router.get('/:id', c.getOne);

router.post('/', c.create);

router.put('/:id', c.update);

router.delete('/:id', c.remove);

module.exports = router;
