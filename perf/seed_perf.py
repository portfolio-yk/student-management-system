"""
seed_perf.py — 부하 테스트용 대용량 데이터 적재 (PostgreSQL)

  학생 2,500명 / 강의 100개 / 성적 100,000건
  성적: 학생 1명당 8학기(2022~2025년 × 1·2학기) × 학기마다 5과목

- psycopg2 execute_values 로 1,000건씩 배치 INSERT
- 랜덤 시드를 고정(SEED=42)해 개선 전/후에 항상 같은 데이터로 비교
- 적재 후 ANALYZE 로 통계 갱신

실행:
  pip install -r perf/requirements.txt
  python perf/seed_perf.py              # 인덱스 포함 (개선 후)
  python perf/seed_perf.py --no-index   # 성적 인덱스 제거 (개선 전 베이스라인)
"""
import argparse
import json
import os
import random
from datetime import datetime, timezone
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_values

SEED = 42
STUDENT_COUNT = 2_500
COURSE_COUNT = 100
SEMESTERS = [y * 10 + t for y in (2022, 2023, 2024, 2025) for t in (1, 2)]  # 8학기
COURSES_PER_SEMESTER = 5
BATCH_SIZE = 1_000

SUBJECTS = ["국어", "수학", "영어", "과학", "사회", "역사", "도덕", "체육", "음악", "미술"]
LAST_NAMES = list("김이박최정강조윤장임한오서신권황안송류홍")
FIRST_NAMES = ["민준", "서연", "도윤", "서윤", "시우", "지우", "하준", "하은", "주원", "지유",
               "지호", "수아", "준서", "지아", "건우", "서아", "현우", "다은", "예준", "채원"]

INDEX_NAME = "idx_grades_student_semester_course"
K6_IDS_PATH = Path(__file__).resolve().parent.parent / "k6" / "data" / "student_ids.json"


def grade_level(score: float) -> str:
    for level, cut in enumerate((90, 80, 70, 60, 50, 40, 30, 20), start=1):
        if score >= cut:
            return str(level)
    return "9"


def connect():
    return psycopg2.connect(
        host=os.getenv("PGHOST", "127.0.0.1"),
        port=int(os.getenv("PGPORT", "5432")),
        user=os.getenv("PGUSER", "postgres"),
        password=os.getenv("PGPASSWORD", "postgres"),
        dbname=os.getenv("PGDATABASE", "student_management"),
    )


def reset(cur):
    # 학생·성적 관련 데이터 초기화 (관리자/교사 계정과 권한 설정은 유지)
    cur.execute("""
        TRUNCATE grades, counselings, special_notes, behaviors, attitudes, attendances,
                 feedbacks, notifications, student_parents, parents, students, courses
        RESTART IDENTITY CASCADE
    """)
    cur.execute("DELETE FROM users WHERE role IN ('student', 'parent')")


def load_courses(cur, rng, teacher_ids):
    rows = []
    for i in range(COURSE_COUNT):
        subject = SUBJECTS[i % len(SUBJECTS)]
        section = i // len(SUBJECTS) + 1
        rows.append((f"{subject} {section:02d}", subject, rng.choice((2, 3)), rng.choice(teacher_ids)))
    return execute_values(
        cur,
        "INSERT INTO courses (name, subject, credit, teacher_id) VALUES %s RETURNING id, teacher_id",
        rows, page_size=BATCH_SIZE, fetch=True,
    )


def load_students(cur, rng):
    users = [
        (f"perf_student_{i:04d}", rng.choice(LAST_NAMES) + rng.choice(FIRST_NAMES), "student")
        for i in range(1, STUDENT_COUNT + 1)
    ]
    user_ids = [r[0] for r in execute_values(
        cur, "INSERT INTO users (login_id, name, role) VALUES %s RETURNING id",
        users, page_size=BATCH_SIZE, fetch=True,
    )]
    students = [
        (uid, (i // 1000) + 1, (i // 40) % 25 + 1, i % 40 + 1)  # 학년 1~3, 반 1~25, 번호 1~40
        for i, uid in enumerate(user_ids)
    ]
    return [r[0] for r in execute_values(
        cur, "INSERT INTO students (user_id, grade_year, class_num, student_num) VALUES %s RETURNING id",
        students, page_size=BATCH_SIZE, fetch=True,
    )]


def grade_rows(rng, student_ids, courses):
    course_ids = [c[0] for c in courses]
    teacher_of = dict(courses)
    for sid in student_ids:
        for code in SEMESTERS:
            year, term = divmod(code, 10)
            input_date = datetime(year, 7 if term == 1 else 12, 20, tzinfo=timezone.utc)
            for cid in rng.sample(course_ids, COURSES_PER_SEMESTER):
                score = round(min(100.0, max(0.0, rng.gauss(72, 14))), 1)
                yield (sid, cid, teacher_of[cid], code, score, grade_level(score), input_date)


def load_grades(cur, rng, student_ids, courses):
    batch, total = [], 0
    sql = ("INSERT INTO grades (student_id, course_id, teacher_id, semester, score, grade_level, input_date) "
           "VALUES %s")
    for row in grade_rows(rng, student_ids, courses):
        batch.append(row)
        if len(batch) == BATCH_SIZE:
            execute_values(cur, sql, batch, page_size=BATCH_SIZE)
            total += len(batch)
            batch.clear()
    if batch:
        execute_values(cur, sql, batch, page_size=BATCH_SIZE)
        total += len(batch)
    return total


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-index", action="store_true",
                        help=f"{INDEX_NAME} 를 제거한다 (개선 전 베이스라인 측정용)")
    args = parser.parse_args()

    rng = random.Random(SEED)
    conn = connect()
    conn.autocommit = False
    with conn, conn.cursor() as cur:
        cur.execute("SELECT id FROM teachers ORDER BY id")
        teacher_ids = [r[0] for r in cur.fetchall()]
        if not teacher_ids:
            raise SystemExit("교사 계정이 없습니다. db/init SQL 이 적용됐는지 확인하세요.")

        reset(cur)
        courses = load_courses(cur, rng, teacher_ids)
        student_ids = load_students(cur, rng)
        total = load_grades(cur, rng, student_ids, courses)

        if args.no_index:
            cur.execute(f"DROP INDEX IF EXISTS {INDEX_NAME}")
        else:
            cur.execute(f"CREATE INDEX IF NOT EXISTS {INDEX_NAME} ON grades (student_id, semester, course_id)")

    # ANALYZE 는 트랜잭션 밖에서 실행
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("ANALYZE")
        cur.execute("SELECT (SELECT count(*) FROM students), (SELECT count(*) FROM courses), "
                    "(SELECT count(*) FROM grades), "
                    f"EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = '{INDEX_NAME}')")
        students, courses_cnt, grades, has_index = cur.fetchone()
    conn.close()

    K6_IDS_PATH.parent.mkdir(parents=True, exist_ok=True)
    K6_IDS_PATH.write_text(json.dumps(student_ids))

    print(f"students={students}  courses={courses_cnt}  grades={grades} (inserted {total})")
    print(f"{INDEX_NAME}: {'있음' if has_index else '없음'}")
    print(f"k6 학생 ID 목록: {K6_IDS_PATH}")


if __name__ == "__main__":
    main()
