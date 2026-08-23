require('dotenv').config()
const express = require('express')
const mongoose = require('mongoose')
const { spawn } = require('child_process')
const cors = require('cors')
const now = new Date();
const app = express()
app.use(express.json())
app.use(cors())

const PORT = process.env.PORT || 5000
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/attendance'

mongoose.connect(MONGODB_URI)
.then(() => console.log('Mongo connected'))
.catch(err => console.log(err))

// Simple health check - useful for Render/Docker to confirm the service is up
app.get('/', (req, res) => {
    res.send('Attendance API is running')
})

const attendanceSchema = new mongoose.Schema({
    name: String,
    attended_time: Number,
    status: String
})


// let pythonProcess = null

// app.post('/start_attendance', (req, res) => {
//     if (pythonProcess) {
//         return res.json({ message: "Already running" })
//     }

//     console.log("START ATTENDANCE API HIT")

//     pythonProcess = spawn('python3', ['attendance_tracking.py'])

//     pythonProcess.on('close', () => {
//         console.log("Python process ended")
//         pythonProcess = null
//     })

//     pythonProcess.on('error', err => {
//         console.error(err)
//         pythonProcess = null
//     })

//     res.json({ message: "Started" })
// })

app.post('/attendance', async (req, res) => {
    date_and_time = now.toLocaleString();
    const Attendance = mongoose.model('attendance '+date_and_time, attendanceSchema)
    try {
        await Attendance.insertMany(req.body)
        res.send("Inserted")
    } catch {
        res.send("Insert error")
    }
})

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
})
