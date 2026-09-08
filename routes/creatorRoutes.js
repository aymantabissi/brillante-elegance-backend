import express from 'express'
import { getCreatorStats, getCreatorsOverview, getCreatorStatsById } from '../controllers/creatorController.js'
import { protect, creatorOnly, managerOrAdmin } from '../middleware/authMiddleware.js'

const router = express.Router()

router.get('/stats', protect, creatorOnly, getCreatorStats)
router.get('/admin/overview', protect, managerOrAdmin, getCreatorsOverview)
router.get('/admin/:id', protect, managerOrAdmin, getCreatorStatsById)

export default router
