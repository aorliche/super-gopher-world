<?php

// Return the serialized level json, if the level exists
header('Content-Type: application/json; charset=utf-8');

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

// Don't use Json, just use a get parameter
$name = $_GET['name'];
$password = $_GET['password'];

$stmt = $conn->prepare('delete from super_gopher_world_levels where name = ? and password = ?');
$stmt->bind_param('ss', $name, $password);
$stmt->execute();

if ($stmt->affected_rows === 0) {
	$err = array('err' => 'Bad level name or password');
	echo json_encode($err);
	die();
}

echo '"success"';

?>
