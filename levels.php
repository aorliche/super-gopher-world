<?php

// Return a list of levels in json array format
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

$stmt = $conn->prepare('select name from super_gopher_world_levels');
$stmt->execute();
$res = $stmt->get_result();

$names = array();

while ($row = $res->fetch_assoc()) {
	array_push($names, $row['name']);
}

echo json_encode($names);
?>
