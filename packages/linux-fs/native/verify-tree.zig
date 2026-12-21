// Use the same maintained SHA-256 implementation for both static Linux targets.
const std = @import("std");
const Sha256 = std.crypto.hash.sha2.Sha256;
var contexts: [3]Sha256 = undefined;

export fn hash_start(i: c_uint) void {
    contexts[i] = Sha256.init(.{});
}

export fn hash_add(i: c_uint, data: [*]const u8, n: usize) void {
    contexts[i].update(data[0..n]);
}

export fn hash_finish(i: c_uint, hex: *[65]u8) void {
    var bytes: [32]u8 = undefined;
    contexts[i].final(&bytes);
    hex[0..64].* = std.fmt.bytesToHex(bytes, .lower);
    hex[64] = 0;
}

extern fn check_tree(argc: usize, argv: [*]const [*:0]const u8) u8;

pub fn main() u8 {
    return check_tree(std.os.argv.len, std.os.argv.ptr);
}
