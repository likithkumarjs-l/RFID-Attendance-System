// ==========================================
// CONFIGURATION
// ==========================================

var TIMEZONE = "Asia/Kolkata";
var TEACHER_EMAIL = "@gmail.com";
var ATTENDANCE_CUTOFF = "09:45:00";


// ==========================================
// COMMON HELPER FUNCTIONS
// ==========================================

function normalizeRollNumber(value) {

  var s = String(value == null ? "" : value)
    .trim()
    .replace(/^'/, "");

  return /^\d+$/.test(s) ? String(Number(s)) : s.toUpperCase();

}

function formatAttendanceDate(timestamp, format) {

  return Utilities.formatDate(
    timestamp,
    TIMEZONE,
    format
  );

}

function parseAttendanceTimestamp(value) {

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  if (value === "" || value == null) {
    return null;
  }

  var parsed = new Date(value);

  return isNaN(parsed.getTime()) ? null : parsed;

}


// ==========================================
// ESP32 RFID ATTENDANCE CONNECTION
// ==========================================

function doGet(e) {

  // Open HTML Dashboard
  if (e.parameter.view === "dashboard") {

    return HtmlService.createHtmlOutputFromFile("Index")
      .setTitle(" Attendance Dashboard");

  }

  try {

    // DYNAMIC STUDENT LOOKUP
    if (e.parameter.action === "lookupStudent") {

      var uid = String(e.parameter.uid || "")
        .trim()
        .toUpperCase();

      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var sheet = ss.getSheetByName("Parents");

      var data = sheet.getDataRange().getValues();

      for (var i = 1; i < data.length; i++) {

        var storedUID = String(data[i][3] || "")
          .trim()
          .toUpperCase();

        if (storedUID === uid) {

          var result = {
            success: true,
            name: String(data[i][1]),
            roll: String(data[i][0])
              .replace(/^'/, "")
              .padStart(3, "0")
          };

          return ContentService
            .createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);

        }

      }

      return ContentService
        .createTextOutput(JSON.stringify({
          success: false
        }))
        .setMimeType(ContentService.MimeType.JSON);

    }


    // RECEIVE NEW RFID CARD SCAN
    if (e.parameter.action === "scanCard") {

      var uid = e.parameter.uid;

      if (!uid) {
        return ContentService.createTextOutput("ERROR: UID missing");
      }

      var cardSheet = SpreadsheetApp
        .getActiveSpreadsheet()
        .getSheetByName("Card Scan");

      cardSheet.appendRow([
        new Date(),
        uid,
        "NEW"
      ]);

      return ContentService.createTextOutput("CARD SCAN RECEIVED");

    }


    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var attendanceSheet = ss.getSheetByName("Attendance");

    if (!attendanceSheet) {
      return ContentService.createTextOutput(
        "ERROR: Attendance sheet not found"
      );
    }

    // Receive ESP32 parameters
    var uid = e.parameter.uid;
    var name = e.parameter.name;
    var roll = e.parameter.roll;
    var receivedStatus = e.parameter.status;

    if (!uid || !name || !roll || !receivedStatus) {
      return ContentService.createTextOutput(
        "ERROR: Missing parameters"
      );
    }

    roll = String(roll).trim().padStart(3, "0");

    // Get current attendance time
    var attendanceTime = new Date();

    var currentTime = Utilities.formatDate(
      attendanceTime,
      TIMEZONE,
      "HH:mm:ss"
    );

    // Automatically classify attendance
    var status;

    if (currentTime <= ATTENDANCE_CUTOFF) {
      status = "PRESENT";
    } else {
      status = "LATE";
    }

    // Save attendance
    attendanceSheet.appendRow([
      attendanceTime,
      uid,
      name,
      roll,
      status
    ]);

    // Send parent arrival notification
    try {

      sendParentEmail(
        name,
        roll,
        attendanceTime,
        status
      );

    } catch (emailError) {

      Logger.log(
        "Parent email error: " + emailError.toString()
      );

    }

    return ContentService.createTextOutput("SUCCESS");

  }

  catch (error) {

    Logger.log("Attendance error: " + error.toString());

    return ContentService.createTextOutput(
      "ERROR: " + error.toString()
    );

  }

}


// ==========================================
// SEND PARENT ARRIVAL EMAIL
// ==========================================

function sendParentEmail(name, roll, attendanceTime, status) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var parentSheet = ss.getSheetByName("Parents");

  if (!parentSheet) {
    throw new Error("Parents sheet not found");
  }

  var data = parentSheet.getDataRange().getValues();

  var parentEmail = "";

  roll = String(roll).trim().padStart(3, "0");

  for (var i = 1; i < data.length; i++) {

    var parentRoll = String(data[i][0])
      .trim()
      .replace(/^'/, "")
      .padStart(3, "0");

    if (parentRoll === roll) {

      parentEmail = String(data[i][2]).trim();

      break;

    }

  }

  if (!parentEmail) {
    throw new Error(
      "Parent email not found for Roll Number: " + roll
    );
  }

  var formattedDate = Utilities.formatDate(
    attendanceTime,
    TIMEZONE,
    "dd-MM-yyyy"
  );

  var formattedTime = Utilities.formatDate(
    attendanceTime,
    TIMEZONE,
    "hh:mm:ss a"
  );

  var subject;

  if (status === "LATE") {
    subject = "Late Arrival - " + name;
  } else {
    subject = "Attendance Marked - " + name;
  }

  var message =
    "<p>Dear Parents,</p>" +
    "<p>Greetings from  National Public School.</p>" +
    "<p>Your child has reached school and attendance has been recorded.</p>" +

    "<p><b>Student Name:</b> " + name + "<br>" +
    "<b>Roll Number:</b> " + roll + "<br>" +
    "<b>Date:</b> " + formattedDate + "<br>" +
    "<b>Time:</b> " + formattedTime + "<br>" +
    "<b>Attendance Status:</b> " + status + "</p>" +

    "<p>Thank you.<br>" +
    " National Public School</p>";

  MailApp.sendEmail({
    to: parentEmail,
    subject: subject,
    htmlBody: message
  });

  Logger.log(
    "Arrival email sent to: " + parentEmail +
    " Status: " + status
  );

}


// ==========================================
// TEST EMAIL
// ==========================================

function testEmail() {

  MailApp.sendEmail({
    to: TEACHER_EMAIL,
    subject: "RFID Attendance System - Test Email",
    body: "Your   Public School RFID Attendance email system is working successfully."
  });

  Logger.log("Test email sent successfully");

}


// ==========================================
// TEST PARENT EMAIL
// ==========================================

function testParentEmail() {

  var testTime = new Date();

  sendParentEmail(
    "",
    "001",
    testTime,
    "PRESENT"
  );

  Logger.log("Parent email test completed");

}


// ==========================================
// CHECK EMAIL SERVICE
// ==========================================

function checkEmailService() {

  Logger.log("Checking Google email service...");

  Logger.log(
    "Active account: " +
    Session.getActiveUser().getEmail()
  );

  Logger.log(
    "Remaining quota: " +
    MailApp.getRemainingDailyQuota()
  );

  Logger.log("Email service available.");

}


// ==========================================
// DAILY ATTENDANCE REPORT
// ==========================================

function generateDailyReport() {

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var attendanceSheet = ss.getSheetByName("Attendance");
  var parentSheet = ss.getSheetByName("Parents");
  var reportSheet = ss.getSheetByName("Daily Report");

  if (!attendanceSheet || !parentSheet || !reportSheet) {
    throw new Error("Required sheet not found");
  }

  var today = Utilities.formatDate(
    new Date(),
    TIMEZONE,
    "dd-MM-yyyy"
  );

  var attendanceData = attendanceSheet.getDataRange().getValues();
  var parentData = parentSheet.getDataRange().getValues();
  var reportData = reportSheet.getDataRange().getValues();

  // Prevent duplicate daily reports
  for (var r = 1; r < reportData.length; r++) {

    var existingDate = reportData[r][0];

    if (existingDate instanceof Date) {

      existingDate = Utilities.formatDate(
        existingDate,
        TIMEZONE,
        "dd-MM-yyyy"
      );

    } else {

      existingDate = String(existingDate).trim();

    }

    if (existingDate === today) {

      Logger.log("Today's report already generated.");

      return;

    }

  }

  // IDENTIFY STUDENT ATTENDANCE
  var studentAttendance = {};

  for (var i = 1; i < attendanceData.length; i++) {

    var timestamp = parseAttendanceTimestamp(attendanceData[i][0]);

    if (!timestamp) continue;

    var attendanceDate = Utilities.formatDate(
      timestamp,
      TIMEZONE,
      "dd-MM-yyyy"
    );

    if (attendanceDate !== today) continue;

    var roll = normalizeRollNumber(attendanceData[i][3])
      .padStart(3, "0");

    if (!studentAttendance[roll]) {

      var scanTime = Utilities.formatDate(
        timestamp,
        TIMEZONE,
        "HH:mm:ss"
      );

      var status = scanTime <= ATTENDANCE_CUTOFF
        ? "PRESENT"
        : "LATE";

      studentAttendance[roll] = {
        status: status,
        time: scanTime
      };

    }

  }

  var presentList = [];
  var lateList = [];
  var absentList = [];

  var totalPresent = 0;
  var totalLate = 0;
  var totalAbsent = 0;

  // PROCESS ALL STUDENTS
  for (var j = 1; j < parentData.length; j++) {

    var rollNumber = normalizeRollNumber(parentData[j][0])
      .padStart(3, "0");

    var studentName = String(parentData[j][1]).trim();
    var parentEmail = String(parentData[j][2]).trim();

    if (!rollNumber || !studentName) continue;

    var status;
    var notificationStatus = "Not Required";

    var scan = studentAttendance[rollNumber];

    if (scan && scan.status === "PRESENT") {

      status = "PRESENT";
      totalPresent++;

      presentList.push(
        rollNumber + " - " + studentName +
        " (" + scan.time + ")"
      );

    } else if (scan && scan.status === "LATE") {

      status = "LATE";
      totalLate++;

      lateList.push(
        rollNumber + " - " + studentName +
        " (" + scan.time + ")"
      );

    } else {

      status = "ABSENT";
      totalAbsent++;

      absentList.push(
        rollNumber + " - " + studentName
      );

      if (parentEmail) {

        try {

          MailApp.sendEmail({

            to: parentEmail,

            subject: "Student Absent -  Public School",

            body:
              "Dear Parent,\n\n" +
              "Our attendance records show that your child has not scanned their RFID card by the 9:45 AM attendance cutoff today.\n\n" +
              "Student Name: " + studentName + "\n" +
              "Roll Number: " + rollNumber + "\n" +
              "Date: " + today + "\n" +
              "Attendance Status: ABSENT\n\n" +
              "If you believe this information is incorrect, please contact the school.\n\n" +
              "Regards,\n" +
              " Public School"

          });

          notificationStatus = "Email Sent";

        } catch (error) {

          notificationStatus = "Email Failed";

          Logger.log(
            "Email error for " + rollNumber + ": " + error
          );

        }

      } else {

        notificationStatus = "Parent Email Missing";

      }

    }

    reportSheet.appendRow([
      today,
      rollNumber,
      studentName,
      status,
      parentEmail,
      notificationStatus
    ]);

  }

  // TEACHER DAILY REPORT
  var totalStudents =
    totalPresent + totalLate + totalAbsent;

  var teacherMessage =

    " NATIONAL PUBLIC SCHOOL\n" +
    "DAILY ATTENDANCE REPORT\n\n" +

    "Date: " + today + "\n\n" +

    "Total Students: " + totalStudents + "\n" +
    "Present Students: " + totalPresent + "\n" +
    "Late Students: " + totalLate + "\n" +
    "Absent Students: " + totalAbsent + "\n\n" +

    "PRESENT STUDENTS\n" +
    "-------------------------\n" +
    (presentList.length ? presentList.join("\n") : "None") +

    "\n\nLATE STUDENTS\n" +
    "-------------------------\n" +
    (lateList.length ? lateList.join("\n") : "None") +

    "\n\nABSENT STUDENTS\n" +
    "-------------------------\n" +
    (absentList.length ? absentList.join("\n") : "None") +

    "\n\nAttendance Cutoff: 9:45 AM\n" +

    "\nReport generated automatically by the Smart RFID Attendance System.";

  MailApp.sendEmail({

    to: TEACHER_EMAIL,

    subject: "Daily Attendance Report - " + today,

    body: teacherMessage

  });

  Logger.log("Daily attendance report sent successfully.");

}


// ==========================================
// SETUP DAILY 10 AM TRIGGER
// ==========================================

function setupDailyTrigger() {

  var triggers = ScriptApp.getProjectTriggers();

  triggers.forEach(function(trigger) {

    if (
      trigger.getHandlerFunction() === "generateDailyReport"
    ) {

      ScriptApp.deleteTrigger(trigger);

    }

  });

  ScriptApp.newTrigger("generateDailyReport")
    .timeBased()
    .everyDays(1)
    .atHour(10)
    .nearMinute(0)
    .create();

  Logger.log("Daily 10 AM attendance report trigger created.");

}


// ==========================================
// TEST ATTENDANCE CLASSIFICATION
// ==========================================

function testAttendanceClassification() {

  var testTimes = [
    "08:30:00",
    "09:45:00",
    "09:46:00",
    "10:15:00"
  ];

  testTimes.forEach(function(time) {

    var status = time <= ATTENDANCE_CUTOFF
      ? "PRESENT"
      : "LATE";

    Logger.log(time + " = " + status);

  });

}


// ==========================================
// TEST LATE ATTENDANCE
// ==========================================

function testLateAttendance() {

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Attendance");

  var testTime = new Date();

  testTime.setHours(9, 50, 0, 0);

  sheet.appendRow([
    testTime,
    "TEST_UID",
    "TEST STUDENT",
    "999",
    "LATE"
  ]);

  Logger.log("Test LATE attendance added successfully.");

}


// ==========================================
// DASHBOARD DATA
// ==========================================


function getDashboardData(selectedDate) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var attendanceSheet = ss.getSheetByName("Attendance");
  var parentSheet = ss.getSheetByName("Parents");

  if (!attendanceSheet || !parentSheet) {
    throw new Error("Attendance or Parents sheet not found");
  }

  var date = selectedDate || Utilities.formatDate(
    new Date(),
    TIMEZONE,
    "yyyy-MM-dd"
  );

  var parents = parentSheet.getDataRange().getValues();
  var attendance = attendanceSheet.getDataRange().getValues();

  var records = {};

  // READ ATTENDANCE RECORDS
  for (var i = 1; i < attendance.length; i++) {

    var timestamp = parseAttendanceTimestamp(attendance[i][0]);

    if (!timestamp) continue;

    var recordDate = Utilities.formatDate(
      timestamp,
      TIMEZONE,
      "yyyy-MM-dd"
    );

    if (recordDate !== date) continue;

    var roll = normalizeRollNumber(attendance[i][3])
      .padStart(3, "0");

    if (!records[roll]) {

      records[roll] = {
        status: String(attendance[i][4])
          .trim()
          .toUpperCase(),

        time: Utilities.formatDate(
          timestamp,
          TIMEZONE,
          "hh:mm:ss a"
        )
      };

    }

  }

  var students = [];

  var present = 0;
  var late = 0;
  var absent = 0;

  // PROCESS ALL REGISTERED STUDENTS
  for (var j = 1; j < parents.length; j++) {

    var rollNumber = normalizeRollNumber(parents[j][0])
      .padStart(3, "0");

    var name = String(parents[j][1]).trim();

    if (!rollNumber || !name) continue;

    var record = records[rollNumber];

    var status = record ? record.status : "ABSENT";

    if (status !== "PRESENT" && status !== "LATE") {
      status = "ABSENT";
    }

    var scanTime = record ? record.time : "-";

    // PRESENT COUNT INCLUDES LATE STUDENTS
    if (status === "PRESENT") {

      present++;

    } else if (status === "LATE") {

      present++;
      late++;

    } else {

      absent++;

    }

    students.push({
      roll: rollNumber,
      name: name,
      status: status,
      time: scanTime
    });

  }

  return {

    total: students.length,

    // Includes PRESENT + LATE
    present: present,

    // Shows only LATE students
    late: late,

    absent: absent,

    percentage: students.length
      ? Math.round((present / students.length) * 100)
      : 0,

    students: students

  };

}


// ==========================================
// REGISTER STUDENT
// ==========================================

function registerStudent(data) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var parentSheet = ss.getSheetByName("Parents");
  var cardSheet = ss.getSheetByName("Card Scan");

  if (!parentSheet || !cardSheet) {
    return "ERROR: Required sheet not found";
  }

  var name = String(data.name || "").trim();
  var roll = String(data.roll || "").trim();
  var email = String(data.email || "").trim();
  var uid = String(data.uid || "").trim().toUpperCase();

  if (!name || !roll || !email || !uid) {
    return "ERROR: Please fill all fields";
  }

  var parents = parentSheet.getDataRange().getValues();

  for (var i = 1; i < parents.length; i++) {

    var existingRoll = normalizeRollNumber(parents[i][0]);

    if (existingRoll === normalizeRollNumber(roll)) {
      return "ERROR: Roll number already registered";
    }

    var existingUID = String(parents[i][3])
      .trim()
      .toUpperCase();

    if (existingUID === uid) {
      return "ERROR: RFID card already registered";
    }

  }

  var cards = cardSheet.getDataRange().getValues();
  var found = false;

  for (var j = 1; j < cards.length; j++) {

    var scannedUID = String(cards[j][1])
      .trim()
      .toUpperCase();

    if (scannedUID === uid && cards[j][2] === "NEW") {
      found = true;
      break;
    }

  }

  if (!found) {
    return "ERROR: Please scan an unregistered RFID card first";
  }

  parentSheet.appendRow([
    "'" + roll,
    name,
    email,
    uid
  ]);

  for (var k = cards.length - 1; k >= 1; k--) {

    if (
      String(cards[k][1]).trim().toUpperCase() === uid &&
      cards[k][2] === "NEW"
    ) {

      cardSheet.getRange(k + 1, 3).setValue("REGISTERED");
      break;

    }

  }

  return "SUCCESS: Student registered successfully";

}


// ==========================================
// GET LATEST CARD SCAN
// ==========================================

function getLatestCardScan(scanStartTime) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Card Scan");

  if (!sheet) {
    return { success: false };
  }

  var data = sheet.getDataRange().getValues();

  for (var i = data.length - 1; i >= 1; i--) {

    var timestamp = data[i][0];
    var uid = String(data[i][1]).trim();
    var status = String(data[i][2]).trim();

    if (
      status === "NEW" &&
      timestamp instanceof Date &&
      timestamp.getTime() >= Number(scanStartTime)
    ) {

      return {
        success: true,
        uid: uid
      };

    }

  }

  return {
    success: false
  };

}


// ==========================================
// UPDATED INDIVIDUAL STUDENT REPORT
// ==========================================

function getStudentReportData(roll) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Attendance");

  if (!sheet) {
    return {
      success: false,
      message: "Attendance sheet not found."
    };
  }

  var today = Utilities.formatDate(
    new Date(),
    TIMEZONE,
    "yyyy-MM-dd"
  );

  var normalizedRoll = normalizeRollNumber(roll);
  var data = sheet.getDataRange().getValues();

  var recordsMap = {};
  var studentName = "";

  // Read attendance history
  for (var i = 1; i < data.length; i++) {

    var row = data[i];

    var timestamp = row[0];
    var name = row[2];
    var rowRoll = normalizeRollNumber(row[3]);
    var status = String(row[4] || "").trim().toUpperCase();

    if (rowRoll !== normalizedRoll) continue;

    if (!studentName) {
      studentName = name;
    }

    var dateObj = parseAttendanceTimestamp(timestamp);

    if (!dateObj) continue;

    var dateKey = Utilities.formatDate(
      dateObj,
      TIMEZONE,
      "yyyy-MM-dd"
    );

    // Keep first scan for each day
    if (!recordsMap[dateKey]) {

      var scanTime = Utilities.formatDate(
        dateObj,
        TIMEZONE,
        "HH:mm:ss"
      );

      if (status !== "PRESENT" && status !== "LATE") {
        status = scanTime <= ATTENDANCE_CUTOFF
          ? "PRESENT"
          : "LATE";
      }

      recordsMap[dateKey] = {
        date: Utilities.formatDate(
          dateObj,
          TIMEZONE,
          "dd/MM/yyyy"
        ),
        status: status,
        time: Utilities.formatDate(
          dateObj,
          TIMEZONE,
          "hh:mm:ss a"
        )
      };

    }

  }

  if (!studentName) {
    return {
      success: false,
      message: "Student attendance history not found."
    };
  }

  // Add today's ABSENT status if no scan exists
  if (!recordsMap[today]) {

    recordsMap[today] = {
      date: Utilities.formatDate(
        new Date(),
        TIMEZONE,
        "dd/MM/yyyy"
      ),
      status: "ABSENT",
      time: "-"
    };

  }

  // Convert records into an array
  var records = Object.keys(recordsMap).map(function(key) {
    return recordsMap[key];
  });

  // Latest date first
  records.sort(function(a, b) {

    var dateA = a.date.split("/").reverse().join("");
    var dateB = b.date.split("/").reverse().join("");

    return dateB.localeCompare(dateA);

  });

  // Calculate attendance
  var present = 0;
  var late = 0;
  var absent = 0;

  records.forEach(function(record) {

    if (record.status === "PRESENT") {
      present++;
    } else if (record.status === "LATE") {
      late++;
    } else if (record.status === "ABSENT") {
      absent++;
    }

  });

  var total = records.length;

  var percentage = total > 0
    ? ((present + late) / total * 100).toFixed(2) + "%"
    : "0%";

  return {
    success: true,
    name: studentName,
    roll: normalizedRoll,
    total: total,
    present: present,
    late: late,
    absent: absent,
    percentage: percentage,
    records: records
  };

}


// ==========================================
// TEST STUDENT REPORT
// ==========================================

function testStudentReport() {

  var result = getStudentReportData("001");

  Logger.log(JSON.stringify(result, null, 2));

}
// ==========================================
// UPDATE STUDENT DETAILS
// ==========================================

function updateStudent(data) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var parentSheet = ss.getSheetByName("Parents");
  var cardSheet = ss.getSheetByName("Card Scan");
  var attendanceSheet = ss.getSheetByName("Attendance");

  if (!parentSheet || !cardSheet || !attendanceSheet) {
    return "ERROR: Required sheet not found";
  }

  var oldRoll = String(data.oldRoll || "")
    .trim()
    .replace(/^'/, "");

  var name = String(data.name || "").trim();
  var newRoll = String(data.roll || "").trim();
  var email = String(data.email || "").trim();
  var uid = String(data.uid || "").trim().toUpperCase();

  if (!oldRoll || !name || !newRoll || !email || !uid) {
    return "ERROR: Please fill all fields";
  }

  var parents = parentSheet.getDataRange().getDisplayValues();

  var studentRow = -1;
  var oldUID = "";

  for (var i = 1; i < parents.length; i++) {

    if (
      normalizeRollNumber(parents[i][0]) ===
      normalizeRollNumber(oldRoll)
    ) {

      studentRow = i + 1;
      oldUID = String(parents[i][3]).trim().toUpperCase();

      break;

    }

  }

  if (studentRow === -1) {
    return "ERROR: Student not found";
  }

  var cards = [];

  for (var j = 1; j < parents.length; j++) {

    if (j + 1 === studentRow) continue;

    if (
      normalizeRollNumber(parents[j][0]) ===
      normalizeRollNumber(newRoll)
    ) {

      return "ERROR: Roll number already registered";

    }

    if (String(parents[j][3]).trim().toUpperCase() === uid) {
      return "ERROR: RFID card already registered";
    }

  }

  if (uid !== oldUID) {

    cards = cardSheet.getDataRange().getValues();

    var found = false;

    for (var k = 1; k < cards.length; k++) {

      var scannedUID = String(cards[k][1])
        .trim()
        .toUpperCase();

      if (scannedUID === uid && cards[k][2] === "NEW") {
        found = true;
        break;
      }

    }

    if (!found) {
      return "ERROR: Please scan the new RFID card first";
    }

  }

  // Update Parents sheet
  parentSheet.getRange(studentRow, 1, 1, 4).setValues([[
    "'" + newRoll,
    name,
    email,
    uid
  ]]);

  // Update historical attendance
  var attendance = attendanceSheet.getDataRange().getValues();

  for (var m = 1; m < attendance.length; m++) {

    var attendanceRoll = normalizeRollNumber(attendance[m][3]);

    if (attendanceRoll === normalizeRollNumber(oldRoll)) {

      attendanceSheet.getRange(m + 1, 3).setValue(name);
      attendanceSheet.getRange(m + 1, 4).setValue("'" + newRoll);

    }

  }

  // Mark newly scanned RFID card as registered
  if (uid !== oldUID) {

    for (var n = cards.length - 1; n >= 1; n--) {

      if (
        String(cards[n][1]).trim().toUpperCase() === uid &&
        cards[n][2] === "NEW"
      ) {

        cardSheet.getRange(n + 1, 3).setValue("REGISTERED");
        break;

      }

    }

  }

  return "SUCCESS: Student details updated successfully";

}


// ==========================================
// GET STUDENT DETAILS
// ==========================================

function getStudentDetails(roll) {

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Parents");

  if (!sheet) {

    return {
      success: false,
      message: "Parents sheet not found"
    };

  }

  var data = sheet.getDataRange().getDisplayValues();

  for (var i = 1; i < data.length; i++) {

    if (
      normalizeRollNumber(data[i][0]) ===
      normalizeRollNumber(roll)
    ) {

      return {

        success: true,

        roll: data[i][0],

        name: data[i][1],

        email: data[i][2],

        uid: data[i][3]

      };

    }

  }

  return {

    success: false,

    message: "Student not found"

  };

}