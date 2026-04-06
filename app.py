from flask import Flask, render_template, request, jsonify
import sqlite3
from datetime import datetime

app = Flask(__name__)
DB_NAME = 'data.db'

# Khởi tạo Database
def init_db():
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('''CREATE TABLE IF NOT EXISTS projects 
                      (id INTEGER PRIMARY KEY AUTOINCREMENT, 
                       name TEXT, 
                       image_data TEXT,
                       created_at TEXT)''')
    conn.commit()
    conn.close()

@app.route('/')
def index():
    return render_template('index.html')

# API lấy danh sách dự án
@app.route('/api/get_projects', methods=['GET'])
def get_projects():
    try:
        conn = sqlite3.connect(DB_NAME)
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, image_data, created_at FROM projects ORDER BY id DESC")
        rows = cursor.fetchall()
        conn.close()
        return jsonify([{"id": r[0], "name": r[1], "image": r[2], "time": r[3]} for r in rows])
    except Exception as e:
        return jsonify([])

# API lưu dự án
@app.route('/api/save_project', methods=['POST'])
def save_project():
    try:
        data = request.json
        name = data.get('name', 'Untitled Project')
        image_data = data.get('image')
        now = datetime.now().strftime("%d/%m/%Y %H:%M")

        conn = sqlite3.connect(DB_NAME)
        cursor = conn.cursor()
        cursor.execute("INSERT INTO projects (name, image_data, created_at) VALUES (?, ?, ?)", 
                       (name, image_data, now))
        conn.commit()
        conn.close()
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})

# API Xóa dự án
@app.route('/api/delete_project/<int:project_id>', methods=['DELETE'])
def delete_project(project_id):
    try:
        conn = sqlite3.connect(DB_NAME)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        conn.commit()
        conn.close()
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})

if __name__ == '__main__':
    init_db()
    app.run(debug=True, port=5000)