const router = require('express').Router();
const c = require('../controllers/materialController');

router.get('/',    c.getAll);
router.get('/:id/download', c.download);
router.get('/:id', c.getOne);
router.post('/',   c.create);
router.put('/:id', c.update);
router.delete('/:id', c.remove);

module.exports = router;
