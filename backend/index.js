const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')

const PORT = process.env.PORT || 5000
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/attendance'

// One collection for every session. `session` groups the rows saved by one attendance run.
const attendanceSchema = new mongoose.Schema(
    {
        session: { type: String, required: true, index: true },
        name: { type: String, required: true, trim: true },
        attended_time: { type: Number, required: true, min: 0 },
        status: { type: String, required: true, enum: ['Present', 'Absent'] },
    },
    { timestamps: true }
)
const Attendance = mongoose.model('Attendance', attendanceSchema)

const app = express()
app.use(express.json())
app.use(cors())

app.get('/health', (req, res) => {
    res.json({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
})

// Save one attendance run: body = JSON array of { name, attended_time, status[, session] }
app.post('/attendance', async (req, res) => {
    if (!Array.isArray(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Send a non-empty JSON array of attendance records.' })
    }
    const fallbackSession = new Date().toISOString()
    const docs = req.body.map((r) => new Attendance({ ...r, session: (r && r.session) || fallbackSession }))
    for (const doc of docs) {
        try {
            await doc.validate()
        } catch (problem) {
            return res.status(400).json({ error: problem.message })
        }
    }
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'Database is not connected.' })
    }
    try {
        await Attendance.insertMany(docs)
        res.status(201).json({ inserted: docs.length })
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Could not save the records.' })
    }
})

// List saved records, newest first. Optional filters: ?session=...&name=...
app.get('/attendance', async (req, res) => {
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'Database is not connected.' })
    }
    const filter = {}
    if (req.query.session) filter.session = String(req.query.session)
    if (req.query.name) filter.name = String(req.query.name)
    const rows = await Attendance.find(filter).sort({ createdAt: -1 }).limit(200).lean()
    res.json(rows)
})

async function start() {
    try {
        await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 })
        console.log('Mongo connected')
    } catch (err) {
        console.error('Mongo connection failed:', err.message)
    }
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`))
}

if (require.main === module) start()

module.exports = app
