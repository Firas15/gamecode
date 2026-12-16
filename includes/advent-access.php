<?php

function gc_advent_return_url($source): ?string {
    return $source === 'advent' && !empty($_SESSION['advent_return']) ? '/pages/advent.php' : null;
}
