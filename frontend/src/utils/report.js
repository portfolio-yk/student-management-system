import * as XLSX from 'xlsx';

function formatDate(d) {
  return d ? new Date(d).toLocaleDateString('ko-KR') : '-';
}

// ── 공통: Excel 다운로드 ──
function downloadExcel(sheets, filename) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(({ name, data }) => {
    const ws = XLSX.utils.json_to_sheet(data);
    // 컬럼 너비 자동 조정
    const cols = Object.keys(data[0] || {}).map(k => ({
      wch: Math.max(k.length * 2, 10)
    }));
    ws['!cols'] = cols;
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  XLSX.writeFile(wb, filename);
}

// ── 성적 보고서 ──
export function downloadGradesReport(student, grades) {
  const data = grades.map(g => ({
    '학년': student.grade_year,
    '반': student.class_num,
    '이름': student.name,
    '연도': g.year,
    '학기': `${g.semester}학기`,
    '과목': g.subject_name,
    '점수': g.score,
    '등급': `${g.grade_level}등급`,
    '평균': g.average,
    '총점': g.total_score,
  }));

  downloadExcel(
    [{ name: '성적', data: data.length ? data : [{ 안내: '성적 데이터가 없습니다.' }] }],
    `${student.name}_성적보고서.xlsx`
  );
}

// ── 상담 내역 보고서 ──
export function downloadCounselingsReport(student, counselings) {
  const data = counselings.map(c => ({
    '학생명': student.name,
    '상담일': formatDate(c.counseling_date),
    '주요내용': c.main_content,
    '다음계획': c.next_plan || '-',
    '교사공유': c.is_shared ? '공유' : '비공개',
    '학부모공개': c.shared_with_parent ? '공개' : '비공개',
  }));

  downloadExcel(
    [{ name: '상담내역', data: data.length ? data : [{ 안내: '상담 데이터가 없습니다.' }] }],
    `${student.name}_상담내역보고서.xlsx`
  );
}

// ── 피드백 요약 보고서 ──
export function downloadFeedbacksReport(student, feedbacks) {
  const data = feedbacks.map(f => ({
    '학생명': student.name,
    '작성일': formatDate(f.created_at),
    '분류': f.category,
    '내용': f.content,
    '학생공개': f.shared_with_student ? '공개' : '비공개',
    '학부모공개': f.shared_with_parent ? '공개' : '비공개',
  }));

  downloadExcel(
    [{ name: '피드백', data: data.length ? data : [{ 안내: '피드백 데이터가 없습니다.' }] }],
    `${student.name}_피드백보고서.xlsx`
  );
}

// ── 전체 종합 보고서 (멀티 시트) ──
export function downloadFullReport(student, { grades, counselings, feedbacks, attendances }) {
  const gradeData = grades.map(g => ({
    '연도': g.year, '학기': `${g.semester}학기`,
    '과목': g.subject_name, '점수': g.score,
    '등급': `${g.grade_level}등급`, '평균': g.average,
  }));

  const counselingData = counselings.map(c => ({
    '상담일': formatDate(c.counseling_date),
    '주요내용': c.main_content,
    '다음계획': c.next_plan || '-',
    '학부모공개': c.shared_with_parent ? '공개' : '비공개',
  }));

  const feedbackData = feedbacks.map(f => ({
    '작성일': formatDate(f.created_at),
    '분류': f.category,
    '내용': f.content,
    '학생공개': f.shared_with_student ? '공개' : '비공개',
    '학부모공개': f.shared_with_parent ? '공개' : '비공개',
  }));

  const attendanceData = attendances.map(a => ({
    '날짜': formatDate(a.date),
    '상태': a.status,
    '사유': a.reason || '-',
  }));

  downloadExcel([
    { name: '성적', data: gradeData.length ? gradeData : [{ 안내: '데이터 없음' }] },
    { name: '상담내역', data: counselingData.length ? counselingData : [{ 안내: '데이터 없음' }] },
    { name: '피드백', data: feedbackData.length ? feedbackData : [{ 안내: '데이터 없음' }] },
    { name: '출결', data: attendanceData.length ? attendanceData : [{ 안내: '데이터 없음' }] },
  ], `${student.name}_종합보고서.xlsx`);
}
