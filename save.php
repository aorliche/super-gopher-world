<?php

// We call this page from a javascript fetch
// Return json with success or error result
header('Content-Type: application/json; charset=utf-8');

// Get page parameters
// Decode as nested associative arrays
$json = json_decode(file_get_contents('php://input'), true);
$name = $json['level']['name'];
$next = $json['level']['next'];
$password = $json['password'];
$levelJson = json_encode($json['level']);	// Re-encode for storing in db

// Connect to database
$servername = "localhost";
$username = "calmprep_anton";
$mysql_password = "MySQL1@bbb";
$dbname = "calmprep_hunimal";
$conn = new mysqli($servername, $username, $mysql_password, $dbname);

if ($conn->connect_error) {
	$err = array('err' => $conn->connect_error);
	echo json_encode($err);
	die();
} 

// Check that password matches name
$stmt = $conn->prepare('select id,password from super_gopher_world_levels where name = ?');
$stmt->bind_param('s', $name);
$stmt->execute();
$res = $stmt->get_result();

// No such name
// We add the level to the table
if ($res->num_rows === 0) {
	$stmt = $conn->prepare('insert into super_gopher_world_levels (name, password, next, json) '
		. 'values (?, ?, ?, ?)');
	$stmt->bind_param('ssss', $name, $password, $next, $levelJson);
	$stmt->execute();
	// Success
	if ($stmt->affected_rows > 0) {
		echo '"success"';
	// Failure
	} else {
		$err = array('err' => 'Failed to create new level');
		echo json_encode($err);
	}
	die();
}

// We already have a level with this name
// Check that we have the right password, and, if so, update the next and level json
$row = $res->fetch_assoc();

// Check that password is correct
$db_password = $row['password'];
if ($password !== $db_password) {
	$err = array('err' => 'Incorrect password');
	echo json_encode($err);
	die();
}

// Update the level data
$stmt = $conn->prepare('update super_gopher_world_levels set next = ?, json = ? where name = ?');
$stmt->bind_param('sss', $next, $levelJson, $name);
$stmt->execute();

// Check success
if ($stmt->affected_rows > 0) {
	echo '"success"';
} else {
	$err = array('err' => 'Failed to update level');
	echo json_encode($err);
}
?>
