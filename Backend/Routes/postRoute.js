const express = require('express');
const router = express.Router();
const Post = require('../Schemas/postSchema');
const User = require('../Schemas/userSchema');
const mongoose = require('mongoose');

// Create a new post
router.post('/addpost', async (req, res) => {
    try {
        const newPost = new Post(req.body);
        const savedPost = await newPost.save();
        res.status(201).json(savedPost);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// Get all posts
router.get('/posts', async (req, res) => {
    try {
        const currentUserId = req.query.currentUserId;
        let posts = await Post.find()
            .populate('userId', 'username usermail')
            .populate('likes', 'username usermail');

        // convert and ensure comments have user info populated
        posts = await Promise.all(posts.map(async p => {
            const obj = p.toObject({ virtuals: false });
            obj.comments = await Promise.all((obj.comments || []).map(async (c) => {
                try {
                    const u = await User.findById(c.userId, 'username usermail');
                    return { ...c, userId: u ? u.toObject() : { _id: c.userId } };
                } catch (e) {
                    return c;
                }
            }));
            return obj;
        }));

        // add likedByCurrentUser flag when currentUserId provided
        if (currentUserId) {
            posts = posts.map(p => {
                p.likedByCurrentUser = (p.likes || []).some(u => u && u._id.toString() === currentUserId);
                return p;
            });
        }

        res.status(200).json(posts);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// get a single post by ID
router.get('/post/:id', async (req, res) => {
    try {
        const currentUserId = req.query.currentUserId;
        let post = await Post.findById(req.params.id)
            .populate('userId', 'username usermail')
            .populate('likes', 'username usermail');
        // ensure comments are populated with user info
        const postObj = post ? post.toObject({ virtuals: false }) : null;
        if (postObj) {
            postObj.comments = await Promise.all((postObj.comments || []).map(async (c) => {
                try {
                    const u = await User.findById(c.userId, 'username usermail');
                    return { ...c, userId: u ? u.toObject() : { _id: c.userId } };
                } catch (e) {
                    return c;
                }
            }));
            post = postObj;
        }
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }

        if (currentUserId) {
            const obj = post.toObject({ virtuals: false });
            obj.likedByCurrentUser = (post.likes || []).some(u => u && u._id.toString() === currentUserId);
            return res.status(200).json(obj);
        }

        res.status(200).json(post);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Get posts by userId
router.get('/posts/user/:userId', async (req, res) => {
    try {
        const currentUserId = req.query.currentUserId;
        let posts = await Post.find({ userId: req.params.userId })
            .populate('userId', 'username usermail')
            .populate('likes', 'username usermail');

        posts = await Promise.all(posts.map(async p => {
            const obj = p.toObject({ virtuals: false });
            obj.comments = await Promise.all((obj.comments || []).map(async (c) => {
                try {
                    const u = await User.findById(c.userId, 'username usermail');
                    return { ...c, userId: u ? u.toObject() : { _id: c.userId } };
                } catch (e) {
                    return c;
                }
            }));
            return obj;
        }));

        if (currentUserId) {
            posts = posts.map(p => {
                p.likedByCurrentUser = (p.likes || []).some(u => u && u._id.toString() === currentUserId);
                return p;
            });
        }

        res.status(200).json(posts);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});


// Update a post
router.put('/updatepost/:id', async (req, res) => {
    try {
        const updatedPost = await Post.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!updatedPost) {
            return res.status(404).json({ message: 'Post not found' });
        }
        res.status(200).json(updatedPost);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }  
});

// Delete a post
router.delete('/deletepost/:id', async (req, res) => {
    try {
        const deletedPost = await Post.findByIdAndDelete(req.params.id);
        if (!deletedPost) {
            return res.status(404).json({ message: 'Post not found' });
        }
        res.status(200).json({ message: 'Post deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Like or unlike a post (toggle)
router.post('/post/:id/like', async (req, res) => {
    try {
        const postId = req.params.id;
        const { userId } = req.body;
        if (!mongoose.Types.ObjectId.isValid(postId) || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: 'Invalid id' });
        }
        const post = await Post.findById(postId);
        if (!post) return res.status(404).json({ message: 'Post not found' });

        const likedIndex = post.likes.findIndex(id => id.toString() === userId);
        if (likedIndex === -1) {
            post.likes.push(userId);
        } else {
            post.likes.splice(likedIndex, 1);
        }

        await post.save();
        res.status(200).json({ likesCount: post.likes.length, likes: post.likes });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Add a comment to a post
router.post('/post/:id/comment', async (req, res) => {
    try {
        const postId = req.params.id;
        const { userId, text } = req.body;
        if (!text || !userId) return res.status(400).json({ message: 'Missing userId or text' });
        if (!mongoose.Types.ObjectId.isValid(postId) || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: 'Invalid id' });
        }
        const post = await Post.findById(postId);
        if (!post) return res.status(404).json({ message: 'Post not found' });

        // include commenter mail/name snapshot so frontend can display reliably
        let commenterMail = null;
        let commenterName = null;
        try {
            const u = await User.findById(userId, 'username usermail');
            if (u) {
                commenterMail = u.usermail;
                commenterName = u.username;
            }
        } catch (e) {}

        const comment = { userId, text, commenterMail, commenterName };
        post.comments.push(comment);
        await post.save();

        // try to populate the comment's userId so frontend gets username and usermail
        await post.populate('comments.userId', 'username usermail').catch(() => {});
        let newComment = post.comments[post.comments.length - 1];

        // ensure we return user info even if populate didn't fill it
        try {
            const user = await User.findById(userId, 'username usermail');
            if (user) {
                newComment = newComment.toObject ? newComment.toObject() : { ...newComment };
                newComment.userId = user.toObject ? user.toObject() : user;
            }
        } catch (e) {
            // ignore
        }

        res.status(201).json(newComment);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Delete a comment from a post (only comment author can delete)
router.delete('/post/:postId/comment/:commentId', async (req, res) => {
    try {
        const { postId, commentId } = req.params;
        const { userId } = req.body; // id of requester
        if (!userId) return res.status(400).json({ message: 'Missing userId in body' });
        if (!mongoose.Types.ObjectId.isValid(postId) || !mongoose.Types.ObjectId.isValid(commentId) || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: 'Invalid id' });
        }

        const post = await Post.findById(postId);
        if (!post) return res.status(404).json({ message: 'Post not found' });

        const comment = post.comments.id(commentId);
        if (!comment) return res.status(404).json({ message: 'Comment not found' });

        // allow deletion only if requester is the comment author
        if (comment.userId.toString() !== userId) {
            return res.status(403).json({ message: 'Not authorized to delete this comment' });
        }

        // remove comment by filtering (works whether subdoc has remove or not)
        post.comments = post.comments.filter(c => c._id.toString() !== commentId);
        await post.save();
        res.status(200).json({ message: 'Comment deleted' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;