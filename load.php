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

$stmt = $conn->prepare('select json from super_gopher_world_levels where name = ?');
$stmt->bind_param('s', $name);
$stmt->execute();
$res = $stmt->get_result();

if ($res->num_rows !== 1) {
	$err = array('err' => 'Bad number of levels (' . $res->num_rows . ') for name ' . $name);
	echo json_encode($err);
	die();
}

echo $res->fetch_assoc()['json'];

?>
